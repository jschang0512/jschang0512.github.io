-- /pt/ 登入的資料庫部分。第一段先跑；新的登入頁上線、確認登得進去之後，才跑第二段。

-- 1. 只有 Edge Function pt-login 叫得動的核對密碼（內容跟 salary_unlock 一樣，IP 由 pt-login 帶進來）
create or replace function public.pt_unlock(p_password text, p_ip text) returns json
language plpgsql security definer set search_path to '' as $function$
declare
  v_who text := 'salary:' || left(coalesce(p_ip, ''), 64);
  v_hash text;
  v_key text;
begin
  perform pg_advisory_xact_lock(hashtext('salary_unlock'));
  delete from public.username_lookup_attempts where ip like 'salary:%' and requested_at < now() - interval '1 day';
  if (select count(*) from public.username_lookup_attempts where ip = v_who and requested_at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.username_lookup_attempts where ip like 'salary:%' and requested_at > now() - interval '10 minutes') >= 100 then
    return json_build_object('ok', false, 'wait', true);
  end if;

  select value into v_hash from public.app_config where key = 'salary_password';
  select value into v_key from public.app_config where key = 'salary_key';
  if v_hash is not null and v_key is not null and length(p_password) between 1 and 100
     and extensions.crypt(btrim(normalize(p_password, NFKC)), v_hash) = v_hash then
    return json_build_object('ok', true, 'id', split_part(v_key, ' ', 1), 'key', split_part(v_key, ' ', 2));
  end if;

  insert into public.username_lookup_attempts (ip) values (v_who);
  return json_build_object('ok', false);
end;
$function$;
revoke all on function public.pt_unlock(text, text) from public, anon, authenticated;
grant execute on function public.pt_unlock(text, text) to service_role;

-- 2. 關掉舊的入口，不然機器人還是可以直接問資料庫。要還原就把 revoke 換成 grant ... to anon, authenticated
-- revoke execute on function public.salary_unlock(text) from public, anon, authenticated;
