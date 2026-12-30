# Google Drive media migration — phase 1 (copy only)

This is an opt-in, owner-only migration tool, not yet a new live storage
backend. Supabase Storage continues to serve all existing and new
attachments. **Do not delete any original objects after running this tool.**

## Configure the owner account

1. Create a Google Cloud project, enable the Google Drive API, configure
   the OAuth consent screen, and create a Web application OAuth client.
2. Grant only `https://www.googleapis.com/auth/drive.file`. In testing
   mode, add the owner as a test user (refresh tokens can expire after
   seven days). For regular personal use, consider production publishing
   status for the OAuth configuration; this does not publish Upwards.
3. Set the authorized redirect URI to
   `https://<your-project-ref>.supabase.co/functions/v1/google-drive-oauth`.
   The app returns to `https://app.upwards.live/settings#google-drive`.
4. In Supabase Edge Function secrets, set:
   - `GOOGLE_DRIVE_CLIENT_ID`
   - `GOOGLE_DRIVE_CLIENT_SECRET`
   - `GOOGLE_DRIVE_REDIRECT_URI` (the exact registered URI)
   - `GOOGLE_DRIVE_OWNER_ID` (the owner's **Supabase Auth user UUID**)
   - `GOOGLE_DRIVE_TOKEN_KEY` (32 random bytes in base64; generate locally
     with `openssl rand -base64 32`; retain securely across deployments)

These must never be committed or put in a `VITE_` variable. The function
stores an AES-GCM-encrypted refresh token in a service-only table, verifies
Supabase authentication and the configured owner UUID on every POST, and
uses a server-generated, single-use ten-minute OAuth state with PKCE. Reconnection
rejects a different Google account. The browser receives only a short-lived
per-file-scoped access token, never the refresh token or client secret.

## Deployment and safe verification

The existing Supabase migration workflow applies the two new service-only
tables and deploys the function on merge to main. Confirm that workflow
and the web deployment succeed. For a manual deployment, from repo root
run `pnpm supabase link --project-ref <your-project-ref>`,
`pnpm supabase db push --dry-run` (review the pending migrations),
`pnpm supabase db push`, then
`pnpm supabase functions deploy google-drive-oauth --no-verify-jwt`.
The public callback needs no Supabase JWT; POST actions validate the owner
token inside the function. Do not set this option on unrelated functions.

1. Sync and export **Data + photos** and **Daily clips** for all years
   before the storage grace period expires. Keep a separate backup.
2. Sign in on the production **website**, open Settings → Google Drive,
   and choose Connect Google Drive. The first connection must authorize
   the intended Google account. Return to Settings and check Connected.
3. Choose Copy and verify media. Keep the tab open, don't sign out, and
   avoid uploading/deleting media on other devices during the copy.
4. The tool traverses the owner's folders in both journal buckets,
   downloads each object, uploads to a private-by-default Upwards folder
   in the account's My Drive, and compares SHA-256/size. A stable key
   derived from bucket and path allows a later storage adapter to resolve
   the same file without rewriting journal rows. On retry it checks the
   existing Drive file, refusing to overwrite a mismatch. No source
   upload, update, or delete is performed.
5. Compare verified count with the current source inventory (at the time
   of planning: 633 photos + 209 clips = 842; this can change). Open some
   old and new files in Drive. The owner-path listing is account-scoped;
   if it omits objects outside the owner prefix or RLS-hidden objects,
   investigate before claiming completeness. Keep folder sharing disabled.
   Do not run multiple copies at once.
6. Report the verified count. A subsequent release must integrate Drive
   reads, uploads, deletions, video playback and backup/restore, prevent
   old-client writes during cutover, and verify all devices before removing
   the old files. This initial migration does not reduce Supabase usage.

When retrying a copy, already present files still download from Supabase
for checksum comparison; this consumes egress. The migration reads files
directly from Supabase and uploads directly to Drive in the browser,
avoiding a video proxy through an Edge Function. This release is tested
with mocked Google/Supabase responses, not live credentials. The first
real connection and copy should be supervised. If consent or transfer
fails, the original files and references remain intact.
