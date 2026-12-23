-- Add the separate Cosplayers roster to an existing OtakuMantra CRM database.
-- Apply after the base schema. Safe to run repeatedly.

create table if not exists public.cosplayers (
    id text primary key default gen_random_uuid()::text,
    creator_name text not null,
    creator_type text,
    instagram text,
    youtube text,
    x_twitter text,
    other_platforms text,
    email text,
    phone_number text,
    city text,
    state text,
    country text,
    niche text,
    followers_instagram numeric(15,2) not null default 0,
    followers_youtube numeric(15,2) not null default 0,
    engagement_rate numeric(8,2) default 0,
    primary_content_type text,
    languages text,
    interested_in_exclusive_mgmt text,
    rate_card_received text,
    gst_available text,
    payment_details_received text,
    priority text,
    assigned_manager text,
    notes text,
    owner_id text references public.users(id) on delete set null,
    created_at timestamp with time zone not null default timezone('utc'::text, now()),
    workspace_id uuid
);

alter table public.cosplayers add column if not exists workspace_id uuid;

update public.cosplayers
set workspace_id = '00000000-0000-0000-0000-000000000001'
where workspace_id is null;

alter table public.cosplayers
    alter column workspace_id set default '00000000-0000-0000-0000-000000000001',
    alter column workspace_id set not null;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'cosplayers_workspace_id_fkey'
          and conrelid = 'public.cosplayers'::regclass
    ) then
        alter table public.cosplayers
            add constraint cosplayers_workspace_id_fkey
            foreign key (workspace_id) references public.workspaces(id) on delete cascade;
    end if;
end $$;

alter table public.cosplayers enable row level security;

drop policy if exists "cosplayers select authenticated" on public.cosplayers;
drop policy if exists "cosplayers insert admin" on public.cosplayers;
drop policy if exists "cosplayers update admin" on public.cosplayers;
drop policy if exists "cosplayers delete admin" on public.cosplayers;

create policy "cosplayers select authenticated" on public.cosplayers
    for select using (auth.uid() is not null);

create policy "cosplayers insert admin" on public.cosplayers
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "cosplayers update admin" on public.cosplayers
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "cosplayers delete admin" on public.cosplayers
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create index if not exists idx_cosplayers_workspace
    on public.cosplayers (workspace_id, created_at desc);
create index if not exists idx_cosplayers_name
    on public.cosplayers (lower(creator_name));
