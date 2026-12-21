-- Read-only. Inspect policy definitions and bucket settings without returning user data.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id in ('prompt-previews-private', 'prompt-previews-public');

select n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on c.relnamespace = n.oid
where (n.nspname = 'public' or (n.nspname = 'storage' and c.relname = 'objects'))
and c.relkind in ('r', 'p');

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects');
