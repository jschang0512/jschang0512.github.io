-- 2026-12 派派照片改放私人 bucket「pai」：只有本人讀得到、寫得了
-- （v1008–v1010 放在公開的 avatars，知道 user id 就能讀到清單和照片；v1011 起 App 會自己把舊檔搬過來）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pai', 'pai', false, 2097152, array['image/png','image/jpeg','application/json'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy pai_own_select on storage.objects for select to authenticated
  using (bucket_id = 'pai' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pai_own_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pai' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pai_own_update on storage.objects for update to authenticated
  using (bucket_id = 'pai' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'pai' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pai_own_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pai' and (storage.foldername(name))[1] = (select auth.uid())::text);
