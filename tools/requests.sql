-- PC Builder customer requests: "Shop add koro" / missing component /
-- price correction. Applied 2026-12-22 to Supabase project
-- xeuxhdtmpkiduwkbhojh (same project as TechUnlock/BazarDam tables).
-- Public can INSERT only (status forced 'pending'); no public SELECT,
-- so customers cannot see each other's requests/contact info.
-- Admin view: Supabase dashboard -> Table Editor -> pcbuilder_requests,
-- or SQL: select * from public.pcbuilder_requests
--         where status='pending' order by created_at desc;
-- Approve by setting status='approved' (shop then added by Muse in the
-- daily pipeline), reject with status='rejected'.
create extension if not exists pgcrypto;
create table if not exists public.pcbuilder_requests(
 id uuid primary key default gen_random_uuid(),
 type text not null check (type in ('shop','component','price_correction')),
 shop_name text check (shop_name is null or char_length(shop_name) between 2 and 80),
 website text check (website is null or char_length(website) between 4 and 200),
 component_name text check (component_name is null or char_length(component_name) between 2 and 160),
 note text check (note is null or char_length(note) <= 500),
 contact text check (contact is null or char_length(contact) <= 80),
 device_id text check (device_id is null or char_length(device_id) <= 64),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 check (type <> 'shop' or (shop_name is not null and website is not null)),
 check (type = 'shop' or component_name is not null)
);
create index if not exists pcb_req_status_idx
 on public.pcbuilder_requests(status, created_at desc);
alter table public.pcbuilder_requests enable row level security;
drop policy if exists pcb_req_insert on public.pcbuilder_requests;
create policy pcb_req_insert on public.pcbuilder_requests for insert
 to anon, authenticated
 with check (status = 'pending');
-- deliberately NO select/update/delete policy for anon/authenticated:
-- only service role / dashboard (admin) can read or moderate.
