-- ============================================================
-- Split Bill — fixed costs are recorded by the database, once a day (2026-12)
--
-- Before: a due fixed cost was recorded by the first browser that opened a currency page,
-- so it could be days late, and a dropped connection between "move to the next period" and
-- "add the expense" lost that period. Now:
-- 1. _sb_record_due() records everything due (each template in its own block: both steps
--    happen or neither does). pg_cron runs it at 00:05 Taiwan time.
-- 2. record_due_recurring() does the same for the caller's own group. The currency page
--    calls it as a safety net and gets back what was added.
--    Old cached app versions keep working: they claim a period with a conditional update,
--    so a period is recorded once whoever gets there first.
-- 3. Turning a paused fixed cost back on starts from the next date; the paused periods are
--    not recorded.
-- 4. Offsetting two debts writes two opposite repayments; the other person now gets one
--    notification instead of two.
-- The rules mirror sbRecur* in shared-ui.js; keep the two in step.
-- ============================================================

-- next period after p_from (interval_day is 1–28 for monthly in the app; clamp to be safe)
create or replace function public._sb_recur_next(p_unit text, p_day int, p_month int, p_from date)
returns date language plpgsql immutable set search_path to 'public' as $$
declare v_first date;
begin
  if p_unit = 'weekly' then return p_from + 7; end if;
  if p_unit = 'yearly' then
    v_first := make_date(extract(year from p_from)::int + 1, coalesce(p_month, extract(month from p_from)::int), 1);
  else
    v_first := (date_trunc('month', p_from) + interval '1 month')::date;
  end if;
  return v_first + least(p_day, extract(day from (v_first + interval '1 month' - interval '1 day'))::int) - 1;
end $$;

-- split p_total by weights; the rounding remainder goes to the largest fractions, so the sum is exact
create or replace function public._sb_recur_split(p_total numeric, p_weights jsonb, p_currency text)
returns jsonb language sql immutable set search_path to 'public' as $$
  with u as (select case when p_currency in ('TWD','JPY','KRW','VND','IDR','KHR','HUF','ISK') then 1 else 100 end as unit),
  w as (select x.ord, x.v->>'member_id' as member_id, (x.v->>'weight')::numeric as weight
          from jsonb_array_elements(p_weights) with ordinality as x(v, ord)),
  s as (select coalesce(nullif(sum(weight), 0), 1) as total from w),
  e as (select w.ord, w.member_id, round(p_total * u.unit) * w.weight / s.total as exact from w, s, u),
  r as (select e.*, row_number() over (order by exact - floor(exact) desc, ord) as rk,
               (select round(p_total * u.unit) from u) - sum(floor(exact)) over () as rest from e)
  select jsonb_agg(jsonb_build_object('member_id', member_id,
           'amount', trim_scale((floor(exact) + case when rk <= rest then 1 else 0 end) / u.unit)) order by ord)
    from r, u
$$;

create or replace function public._sb_record_due(p_group uuid)
returns setof uuid language plpgsql security definer set search_path to 'public' as $$
declare
  v_today date := (now() at time zone 'Asia/Taipei')::date;
  v_tid uuid;
  r public.recurring_expenses%rowtype;
  v_amt numeric;
  v_shares jsonb;
  v_payers jsonb;
  v_next date;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_new uuid[];
begin
  perform set_config('sb.keep_group', 'on', true);  -- expenses keep the group of the fixed cost
  for v_tid in
    select id from recurring_expenses
     where active and not variable_amount and next_due_date <= v_today and (p_group is null or group_id = p_group)
     order by next_due_date, created_at
  loop
    v_new := '{}';
    begin  -- one that fails is undone as a whole and tried again next time; the others go on
      for i in 1..60 loop  -- catches up on periods that were missed
        select * into r from recurring_expenses
         where id = v_tid and active and not variable_amount and next_due_date <= v_today
         for update skip locked;
        exit when not found;
        if r.end_date is not null and r.next_due_date > r.end_date then
          update recurring_expenses set active = false where id = r.id;
          exit;
        end if;

        v_amt := case when r.next_amount is not null and r.next_amount_from <= r.next_due_date then r.next_amount else r.amount end;
        v_shares := r.shares;
        v_payers := r.payers;
        if v_amt <> r.amount then
          v_shares := _sb_recur_split(v_amt, case
            when r.split_mode = 'ratio' and jsonb_typeof(r.split_weights) = 'array' and jsonb_array_length(r.split_weights) > 0 then r.split_weights
            else (select jsonb_agg(jsonb_build_object('member_id', x->>'member_id', 'weight', (x->>'amount')::numeric) order by o)
                    from jsonb_array_elements(r.shares) with ordinality as z(x, o)) end, r.currency);
          v_payers := _sb_recur_split(v_amt, (select jsonb_agg(jsonb_build_object('member_id', x->>'member_id',
                        'weight', coalesce(nullif((x->>'amount')::numeric, 0), 1)) order by o)
                    from jsonb_array_elements(r.payers) with ordinality as z(x, o)), r.currency);
        end if;
        v_next := _sb_recur_next(r.interval_unit, r.interval_day, r.interval_month, r.next_due_date);

        insert into expenses (group_id, description, category, amount, currency, payers, shares, expense_date, created_by, note)
        values (r.group_id, r.description, r.category, v_amt, r.currency, v_payers, v_shares, r.next_due_date, r.created_by,
                '[recurring:' || r.id || ']')
        returning id into v_id;
        v_new := v_new || v_id;

        update recurring_expenses set
          next_due_date = v_next,
          schedule_rev = schedule_rev + 1,
          amount = v_amt, shares = v_shares, payers = v_payers,
          next_amount = case when r.next_amount_from <= r.next_due_date then null else next_amount end,
          next_amount_from = case when r.next_amount_from <= r.next_due_date then null else next_amount_from end,
          generated_count = generated_count + 1,
          last_generated_date = v_today,
          active = not ((r.total_count is not null and r.generated_count + 1 >= r.total_count)
                     or (r.end_date is not null and v_next > r.end_date))
         where id = r.id;
      end loop;
      v_ids := v_ids || v_new;
    exception when others then
      raise warning 'fixed cost % was not recorded: %', v_tid, sqlerrm;
    end;
  end loop;
  perform set_config('sb.keep_group', '', true);
  return query select unnest(v_ids);
end $$;

create or replace function public.record_due_recurring()
returns setof uuid language plpgsql security definer set search_path to 'public' as $$
declare v_group uuid := my_group_id();
begin
  if v_group is null then return; end if;
  return query select * from _sb_record_due(v_group);
end $$;

revoke execute on function public._sb_recur_next(text, int, int, date) from public, anon, authenticated;
revoke execute on function public._sb_recur_split(numeric, jsonb, text) from public, anon, authenticated;
revoke execute on function public._sb_record_due(uuid) from public, anon, authenticated;
revoke execute on function public.record_due_recurring() from public, anon;
grant execute on function public.record_due_recurring() to authenticated;

-- the group normally comes from who is signed in; the daily job is nobody
create or replace function public.set_group_id_from_active()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if current_setting('sb.keep_group', true) = 'on' then return new; end if;
  new.group_id := (select active_group_id from public.user_settings where user_id = auth.uid());
  return new;
end $$;

-- turned back on after a pause: carry on from the next date, today included
create or replace function public.recurring_resume()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if new.active and not old.active and new.next_due_date = old.next_due_date and new.next_due_date < v_today then
    while new.next_due_date < v_today loop
      new.next_due_date := _sb_recur_next(new.interval_unit, new.interval_day, new.interval_month, new.next_due_date);
    end loop;
    new.schedule_rev := new.schedule_rev + 1;
  end if;
  return new;
end $$;
revoke execute on function public.recurring_resume() from public, anon, authenticated;  -- the trigger still works
drop trigger if exists trg_recurring_resume on public.recurring_expenses;
create trigger trg_recurring_resume before update of active on public.recurring_expenses
  for each row execute function public.recurring_resume();

-- ---------- one notification per offset ----------
do $do$
declare v_def text; v_new text;
begin
  v_def := replace(pg_get_functiondef('public.notify_expense_or_repayment'::regproc), E'\r', '');
  if position('v_offset' in v_def) = 0 then
    v_new := replace(v_def, E'  v_recurring boolean := false;\n', E'  v_recurring boolean := false;\n  v_offset boolean := false;\n');
    v_new := replace(v_new, E'    v_type := ''repayments_'' || lower(TG_OP);\n',
      E'    v_type := ''repayments_'' || lower(TG_OP);\n' ||
      E'    -- an offset is two opposite repayments; the other person hears about it once\n' ||
      E'    v_offset := TG_OP = ''INSERT'' and NEW.offset_group is not null and exists (\n' ||
      E'      select 1 from repayments r where r.offset_group = NEW.offset_group and r.id <> NEW.id\n' ||
      E'         and r.from_member = NEW.to_member and r.to_member = NEW.from_member);\n');
    v_new := replace(v_new, E'      continue when v_member is null or v_member = v_editor;\n',
      E'      continue when v_member is null or v_member = v_editor;\n' ||
      E'      continue when v_offset and exists (\n' ||
      E'        select 1 from repayments r join notifications n on n.related_id = r.id\n' ||
      E'         where r.offset_group = NEW.offset_group and r.id <> NEW.id and n.member_id = v_member);\n');
    v_new := replace(v_new, E'        ''role'', case when v_member = NEW.to_member then ''to'' else ''from'' end,\n',
      E'        ''role'', case when v_offset then ''offset'' when v_member = NEW.to_member then ''to'' else ''from'' end,\n' ||
      E'        ''other'', case when v_offset then (select name from members\n' ||
      E'                    where id = case when v_member = NEW.to_member then NEW.from_member else NEW.to_member end) end,\n');
    if (length(v_new) - length(replace(v_new, 'v_offset', ''))) / length('v_offset') <> 5 then
      raise exception 'notify_expense_or_repayment is not what this script expects';
    end if;
    execute v_new;
  end if;

  v_def := replace(pg_get_functiondef('public.notif_text_zh'::regproc), E'\r', '');
  if position('''offset''' in v_def) = 0 then
    v_new := replace(v_def, E'  elsif p_kind in (''repayments_insert'', ''repayments_update'') then\n',
      E'  elsif p_kind = ''repayments_insert'' and p->>''role'' = ''offset'' then\n' ||
      E'    title := v_actor || ''抵銷了一筆帳'';\n' ||
      E'    body := ''你和'' || coalesce(p->>''other'', ''?'') || ''互欠的部分各少 '' || v_amount || ''，不用轉帳'';\n' ||
      E'  elsif p_kind in (''repayments_insert'', ''repayments_update'') then\n');
    if v_new = v_def then raise exception 'notif_text_zh is not what this script expects'; end if;
    execute v_new;
  end if;
end $do$;

-- 00:05 Taiwan time (cron runs on GMT)
select cron.schedule('recurring-record-due', '5 16 * * *', 'select count(*) from public._sb_record_due(null)');
