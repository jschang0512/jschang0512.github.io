-- ============================================================
-- v1072：支出、還款的修改紀錄
--
-- 1. ledger_history：每次修改、刪除、復原各記一筆（誰、什麼時候、改之前和改之後的整列）。
--    由資料庫的 trigger 寫，不管從哪個畫面改（記一筆、AI 拆單、改匯率、活動結帳）都記得到；
--    瀏覽器只能讀，不能寫。只有同一個群組的成員讀得到；刪掉群組時一起刪掉。
-- 2. 記錄者（created_by）不再因為別人修改就換人。以前編輯會把它蓋成改的人，因為通知和
--    「等對方確認」都拿它當「動手的人」；現在改用登入的人判斷。
-- 3. edited_at：最後一次改內容的時間（只換收據照片、按「收到了」不算）。
-- 4. restore_ledger_rows()：把刪掉的放回來（連留言）。以前「復原」是從瀏覽器重新新增，
--    規則只准新增「自己記的」，所以刪了別人記的帳會救不回來。
--
-- 「認領成員」搬帳時會設 sb.claim_merge = on，那種不算修改，不記也不通知。
-- 整份可以重跑。
-- ============================================================

alter table public.expenses   add column if not exists edited_at timestamptz;
alter table public.repayments add column if not exists edited_at timestamptz;

create table if not exists public.ledger_history (
  id         bigint generated always as identity primary key,
  group_id   uuid not null references public.groups(id) on delete cascade,
  kind       text not null check (kind in ('expense', 'repayment')),
  row_id     uuid not null,                       -- 不設外鍵：帳刪掉了，紀錄要留著
  op         text not null check (op in ('edit', 'delete', 'restore')),
  actor      uuid references public.members(id) on delete set null,
  currencies text[] not null default '{}',        -- 改幣別時兩個都記，兩邊的幣別頁都看得到
  before     jsonb,
  after      jsonb,
  comments   jsonb,                               -- 刪除支出時，連留言一起留著，復原才放得回去
  at         timestamptz not null default now()
);
create index if not exists ledger_history_group_idx on public.ledger_history (group_id, id desc);
create index if not exists ledger_history_row_idx   on public.ledger_history (row_id, id desc);
create index if not exists ledger_history_actor_idx on public.ledger_history (actor);

alter table public.ledger_history enable row level security;
revoke all on public.ledger_history from public, anon, authenticated;
grant select on public.ledger_history to authenticated;
drop policy if exists ledger_history_select on public.ledger_history;
create policy ledger_history_select on public.ledger_history for select to authenticated
  using (group_id = (select public.my_group_id()));

-- 比對「內容有沒有變」用的樣子：系統自己改的欄位不算
create or replace function public._sb_ledger_core(p jsonb)
returns jsonb language sql immutable set search_path to 'public' as $$
  select p - array['edited_at', 'confirm_status', 'confirmed_at', 'receipt_image_path', 'created_by', 'created_at', 'group_id']
$$;

-- 修改前：記錄者維持原來的人，內容真的有變才更新 edited_at
create or replace function public.ledger_before_update()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if current_setting('sb.claim_merge', true) = 'on' then return NEW; end if;
  NEW.created_by := coalesce(OLD.created_by, NEW.created_by);
  NEW.edited_at := case when _sb_ledger_core(to_jsonb(NEW)) is distinct from _sb_ledger_core(to_jsonb(OLD))
                        then now() else OLD.edited_at end;
  return NEW;
end $$;

-- 修改後、刪除前：記一筆（刪除要在「前」記，不然留言已經跟著刪掉了）
create or replace function public.ledger_log()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_kind text := case TG_TABLE_NAME when 'expenses' then 'expense' else 'repayment' end;
begin
  if TG_OP = 'DELETE' then
    -- 群組整個刪掉時（帳跟著一起刪），群組已經不在了，不用記也記不進去
    if current_setting('sb.claim_merge', true) is distinct from 'on' and exists (select 1 from groups g where g.id = OLD.group_id) then
      insert into ledger_history (group_id, kind, row_id, op, actor, currencies, before, comments)
      values (OLD.group_id, v_kind, OLD.id, 'delete', my_member_id(), array[OLD.currency], to_jsonb(OLD),
        case when v_kind = 'expense' then (select jsonb_agg(to_jsonb(c) order by c.created_at) from expense_comments c where c.expense_id = OLD.id) end);
    end if;
    return OLD;
  end if;
  if NEW.group_id is not null and current_setting('sb.claim_merge', true) is distinct from 'on'
     and _sb_ledger_core(to_jsonb(NEW)) is distinct from _sb_ledger_core(to_jsonb(OLD)) then
    insert into ledger_history (group_id, kind, row_id, op, actor, currencies, before, after)
    values (NEW.group_id, v_kind, NEW.id, 'edit', my_member_id(),
      case when NEW.currency is distinct from OLD.currency then array[OLD.currency, NEW.currency] else array[NEW.currency] end,
      to_jsonb(OLD), to_jsonb(NEW));
  end if;
  return NEW;
end $$;

drop trigger if exists trg_ledger_before_update on public.expenses;
create trigger trg_ledger_before_update before update on public.expenses   for each row execute function public.ledger_before_update();
drop trigger if exists trg_ledger_before_update on public.repayments;
create trigger trg_ledger_before_update before update on public.repayments for each row execute function public.ledger_before_update();
drop trigger if exists trg_ledger_log_edit on public.expenses;
create trigger trg_ledger_log_edit   after update  on public.expenses   for each row execute function public.ledger_log();
drop trigger if exists trg_ledger_log_edit on public.repayments;
create trigger trg_ledger_log_edit   after update  on public.repayments for each row execute function public.ledger_log();
drop trigger if exists trg_ledger_log_delete on public.expenses;
create trigger trg_ledger_log_delete before delete on public.expenses   for each row execute function public.ledger_log();
drop trigger if exists trg_ledger_log_delete on public.repayments;
create trigger trg_ledger_log_delete before delete on public.repayments for each row execute function public.ledger_log();

-- 記錄者不再換人之後，「把自己從這筆拿掉」的那一次修改，改完就跟自己無關了；
-- 沒有寫 WITH CHECK 時會拿 USING 去檢查改完的樣子而被擋下。誰能改仍然由 USING 決定。
alter policy expenses_update_owner   on public.expenses   with check (group_id = (select public.my_group_id()));
alter policy repayments_update_owner on public.repayments with check (group_id = (select public.my_group_id()));

-- 三個舊函式改用「登入的人」當動手的人。直接從資料庫現有的版本改那幾處，其他一個字都不動；
-- 找不到要改的地方就停下來，什麼都不套用。
do $mig$
declare v_def text; v_new text;
begin
  -- 通知：修改時的「誰」
  v_def := pg_get_functiondef('public.notify_expense_or_repayment()'::regprocedure);
  if position('v_editor' in v_def) = 0 then
    v_new := replace(v_def, 'NEW.created_by', 'v_editor');
    v_new := replace(v_new, E'  v_text record;\nbegin\n', E'  v_text record;\n  v_editor uuid := case when TG_OP = ''UPDATE'' then coalesce(my_member_id(), NEW.created_by) else NEW.created_by end;\nbegin\n');
    if (length(v_def) - length(replace(v_def, 'NEW.created_by', ''))) / length('NEW.created_by') <> 4
       or position('v_editor uuid := case' in v_new) = 0 then raise exception 'notify_expense_or_repayment is not the version expected'; end if;
    execute v_new;
  end if;

  -- 還款要不要等收款人確認：看是誰改的，不是當初誰記的
  v_def := pg_get_functiondef('public.repayment_confirm_guard()'::regprocedure);
  if position('coalesce(v_me, NEW.created_by)' in v_def) = 0 then
    v_new := replace(v_def, 'and NEW.created_by is distinct from NEW.to_member',
      'and (case when TG_OP = ''UPDATE'' then coalesce(v_me, NEW.created_by) else NEW.created_by end) is distinct from NEW.to_member');
    if v_new = v_def then raise exception 'repayment_confirm_guard is not the version expected'; end if;
    execute v_new;
  end if;

  -- 復原時把留言放回去，不要再通知大家一次
  v_def := pg_get_functiondef('public.notify_expense_comment()'::regprocedure);
  if position('sb.claim_merge' in v_def) = 0 then
    v_new := replace(v_def, E'begin\n  select * into v_exp', E'begin\n  if current_setting(''sb.claim_merge'', true) = ''on'' then return NEW; end if;\n  select * into v_exp');
    if v_new = v_def then raise exception 'notify_expense_comment is not the version expected'; end if;
    execute v_new;
  end if;
end $mig$;

-- 把刪掉的放回來，回傳放回幾筆。已經在的不動；一鍵抵銷是兩筆一組，給一筆就兩筆都放回來。
-- 跨幣別轉移的不給放回（另一邊的帳可能已經不一樣了），請重新轉一次。
create or replace function public.restore_ledger_rows(p_kind text, p_ids uuid[])
returns integer language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := my_member_id(); v_group uuid := my_group_id(); v_ids uuid[]; h ledger_history; v_party boolean; v_n int := 0;
begin
  if v_me is null or v_group is null then raise exception 'not a member'; end if;
  if p_kind is null or p_kind not in ('expense', 'repayment') or coalesce(array_length(p_ids, 1), 0) not between 1 and 20 then raise exception 'bad request'; end if;

  select array_agg(distinct x.row_id) into v_ids from ledger_history x
   where x.group_id = v_group and x.kind = p_kind and x.op = 'delete'
     and (x.row_id = any(p_ids) or x.before->>'offset_group' in (
       select y.before->>'offset_group' from ledger_history y
        where y.group_id = v_group and y.kind = p_kind and y.op = 'delete' and y.row_id = any(p_ids)));

  perform set_config('sb.claim_merge', 'on', true);  -- 放回原樣：不通知、不改確認狀態、不算修改
  for h in select distinct on (l.row_id) l.* from ledger_history l
            where l.group_id = v_group and l.kind = p_kind and l.row_id = any(v_ids) order by l.row_id, l.id desc loop
    continue when h.op <> 'delete';
    if coalesce(h.before->>'note', '') || coalesce(h.before->>'description', '') || coalesce(h.before->>'offset_group', '') ilike '%xcur%' then raise exception 'cross-currency rows cannot be restored'; end if;
    v_party := h.actor = v_me or h.before->>'created_by' = v_me::text or h.before->>'from_member' = v_me::text or h.before->>'to_member' = v_me::text
      or exists (select 1 from jsonb_array_elements(coalesce(nullif(h.before->'payers', 'null'), '[]') || coalesce(nullif(h.before->'shares', 'null'), '[]')) x where x->>'member_id' = v_me::text);
    if v_party is not true then raise exception 'not allowed'; end if;

    if p_kind = 'expense' then
      insert into expenses select * from jsonb_populate_record(null::expenses, h.before) on conflict (id) do nothing;
      continue when not found;
      insert into expense_comments select * from jsonb_populate_recordset(null::expense_comments, coalesce(h.comments, '[]')) on conflict (id) do nothing;
    else
      insert into repayments select * from jsonb_populate_record(null::repayments, h.before) on conflict (id) do nothing;
      continue when not found;
    end if;
    insert into ledger_history (group_id, kind, row_id, op, actor, currencies, after) values (v_group, p_kind, h.row_id, 'restore', v_me, h.currencies, h.before);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function public._sb_ledger_core(jsonb), public.ledger_before_update(), public.ledger_log() from public, anon, authenticated;
revoke all on function public.restore_ledger_rows(text, uuid[]) from public, anon;
grant execute on function public.restore_ledger_rows(text, uuid[]) to authenticated;
