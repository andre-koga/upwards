alter table public.google_drive_connections
  add column media_enabled boolean not null default false;

-- Expose only the signed-in user's provider bit, never OAuth credentials.
create function public.uses_google_drive_media()
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.google_drive_connections
    where user_id = auth.uid() and media_enabled
  );
$$;
revoke all on function public.uses_google_drive_media() from public;
grant execute on function public.uses_google_drive_media() to authenticated;

-- Even old clients must not upload, replace or delete source objects after
-- activation. The service role remains available for a later verified cleanup.
create policy "Drive migration locks legacy uploads" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id not in ('journal-photos','journal-videos')
    or not (select public.uses_google_drive_media()));
create policy "Drive migration locks legacy updates" on storage.objects
  as restrictive for update to authenticated
  using (bucket_id not in ('journal-photos','journal-videos')
    or not (select public.uses_google_drive_media()))
  with check (bucket_id not in ('journal-photos','journal-videos')
    or not (select public.uses_google_drive_media()));
create policy "Drive migration locks legacy deletes" on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id not in ('journal-photos','journal-videos')
    or not (select public.uses_google_drive_media()));
