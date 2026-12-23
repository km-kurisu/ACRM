-- ============================================================
-- OtakuMantra CRM — Supabase schema
-- Run this in the Supabase SQL editor (or `supabase db push`)
-- Mirrors the workbook: Master Data / Outreach / Confirmed /
-- Brand Deals / Lists, with Clerk-managed auth (org-based RBAC).
-- ============================================================

-- Used for UUID-ish id generation
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- users — mirror of Clerk users, populated by /api/clerk-sync
-- ------------------------------------------------------------
create table if not exists public.users (
    id text primary key,
    full_name text not null default '',
    email text,
    image_url text,
    username text,
    initials text not null default '',
    role text not null default 'member' check (role in ('admin', 'member', 'viewer')),
    status text not null default 'Invited',
    created_at timestamp with time zone not null default timezone('utc'::text, now()),
    updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.custom_roles (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    description text,
    permissions jsonb not null default '[]'::jsonb,
    workspace_ids uuid[] not null default '{}'::uuid[],
    created_by text not null references public.users(id) on delete restrict,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);
alter table public.custom_roles add column if not exists permissions jsonb not null default '[]'::jsonb;
alter table public.custom_roles add column if not exists workspace_ids uuid[] not null default '{}'::uuid[];

-- ------------------------------------------------------------
-- creators — Master Data sheet
-- ------------------------------------------------------------
create table if not exists public.creators (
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
    niche text check (niche in ('Cosplay','Fan Art / Illustration','AMV Editing','Anime Commentary / Review','Voice Acting / Dubbing','Anime News','Figure Collecting','Manga Content','Gaming + Anime','Anime Merch Reviews')),
    followers_instagram numeric(15,2) not null default 0,
    followers_youtube numeric(15,2) not null default 0,
    engagement_rate numeric(8,2) default 0,
    primary_content_type text,
    languages text,
    interested_in_exclusive_mgmt text check (interested_in_exclusive_mgmt in ('Yes','No','Maybe')),
    rate_card_received text check (rate_card_received in ('Yes','No')),
    gst_available text check (gst_available in ('Yes','No')),
    payment_details_received text check (payment_details_received in ('Yes','No')),
    priority text check (priority in ('High','Medium','Low')),
    assigned_manager text,
    notes text,
    owner_id text references public.users(id) on delete set null,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- cosplayers — separate roster with the same profile fields
-- ------------------------------------------------------------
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
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- outreach — Outreach sheet (one row per creator, follow-ups)
-- ------------------------------------------------------------
create table if not exists public.outreach (
    id text primary key default gen_random_uuid()::text,
    creator_id text not null references public.creators(id) on delete cascade,
    contact_method text check (contact_method in ('Email','Instagram','X (Twitter)','WhatsApp','Other')),
    date_contacted date,
    next_follow_up_date date,
    follow_up_1 date,
    follow_up_2 date,
    follow_up_3 date,
    current_status text check (current_status in ('No Response','Awaiting Reply','Interested','Not Interested','Negotiating','Signed','On Hold')),
    outcome text check (outcome in ('Pending','Signed','Rejected','No Response')),
    notes text,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- contracts — Confirmed sheet (presence = creator is Signed)
-- ------------------------------------------------------------
create table if not exists public.contracts (
    id text primary key default gen_random_uuid()::text,
    creator_id text not null references public.creators(id) on delete cascade,
    contract_type text check (contract_type in ('Exclusive Management','Non-Exclusive Management','Brand Deal Only','Project-Based','Ambassadorship')),
    start_date date,
    end_date date,
    exclusivity text check (exclusivity in ('Yes','No')),
    renewal_reminder date,
    contract_status text check (contract_status in ('Draft','Active','Renewed','Expired','Terminated')),
    notes text,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- companies — normalized "Brand" from Brand Deals + Master Data
-- ------------------------------------------------------------
create table if not exists public.companies (
    id text primary key default gen_random_uuid()::text,
    name text not null,
    domain text,
    logo text,
    industry text,
    notes text,
    owner_id text references public.users(id) on delete set null,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- deals — Brand Deals sheet
-- ------------------------------------------------------------
create table if not exists public.deals (
    id text primary key default gen_random_uuid()::text,
    creator_id text not null references public.creators(id) on delete cascade,
    company_id text not null references public.companies(id) on delete cascade,
    campaign text not null default '',
    deal_value numeric(12,2) not null default 0,
    agency_commission numeric(12,2) not null default 0,
    campaign_status text check (campaign_status in ('Pitched','Confirmed','In Progress','Completed','Cancelled')),
    invoice_status text check (invoice_status in ('Not Sent','Sent','Overdue')),
    payment_status text check (payment_status in ('Pending','Partial','Paid')),
    due_date date,
    completion_date date,
    notes text,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- deal_creators — one deal can involve many creators
-- ------------------------------------------------------------
create table if not exists public.deal_creators (
    deal_id text not null references public.deals(id) on delete cascade,
    creator_id text not null references public.creators(id) on delete cascade,
    primary key (deal_id, creator_id)
);

alter table public.deal_creators enable row level security;

create policy "deal_creators select authenticated" on public.deal_creators
    for select using (auth.uid() is not null);

create policy "deal_creators insert admin" on public.deal_creators
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "deal_creators delete admin" on public.deal_creators
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create index if not exists idx_deal_creators_creator on public.deal_creators (creator_id);

-- Backfill links from the old single-creator column, then drop it.
do $$
begin
    if exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'deals' and column_name = 'creator_id'
    ) then
        insert into public.deal_creators (deal_id, creator_id)
        select id, creator_id from public.deals where creator_id is not null
        on conflict do nothing;

        drop index if exists idx_deals_creator;
        alter table public.deals drop column creator_id;
    end if;
end $$;

-- ------------------------------------------------------------
-- Row Level Security
-- All authenticated users in the Clerk org share one agency's
-- dataset (creators/cosplayers/outreach/contracts/deals/companies). RLS
-- grants full access to every logged-in user; membership/RBAC
-- is enforced at the UI layer by the Clerk org role.
-- ------------------------------------------------------------
alter table public.users enable row level security;
alter table public.creators enable row level security;
alter table public.cosplayers enable row level security;
alter table public.outreach enable row level security;
alter table public.contracts enable row level security;
alter table public.companies enable row level security;
alter table public.deals enable row level security;

create policy "users select own org" on public.users for select using (auth.uid() is not null);
create policy "users update own org" on public.users for update using (auth.uid() is not null);

-- ------------------------------------------------------------
-- workspaces — multi-workspace support (future-proofing)
-- ------------------------------------------------------------
create table if not exists public.workspaces (
    id uuid primary key default gen_random_uuid(),
    name text not null default 'default',
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- Seed default and Writers Den workspaces
insert into public.workspaces (id, name) values
    ('00000000-0000-0000-0000-000000000001', 'Default'),
    ('00000000-0000-0000-0000-000000000002', 'Writers Den')
on conflict do nothing;

-- ------------------------------------------------------------
-- workspace_members — users can belong to multiple workspaces
-- Users with no rows fall back to the Default workspace.
-- ------------------------------------------------------------
create table if not exists public.workspace_members (
    user_id text not null references public.users(id) on delete cascade,
    workspace_id uuid not null references public.workspaces(id) on delete cascade,
    created_at timestamp with time zone not null default timezone('utc'::text, now()),
    primary key (user_id, workspace_id)
);

alter table public.workspace_members enable row level security;

drop policy if exists "workspace_members select own or admin" on public.workspace_members;
create policy "workspace_members select own or admin" on public.workspace_members
    for select using (
        auth.uid()::text = user_id or
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create index if not exists idx_workspace_members_workspace
    on public.workspace_members (workspace_id);

-- ------------------------------------------------------------
-- Scope all workspace content tables to a workspace.
-- Existing rows belong to the Default workspace.
-- ------------------------------------------------------------
do $$
declare
    t text;
    default_workspace constant text := '00000000-0000-0000-0000-000000000001';
begin
    foreach t in array array['creators', 'cosplayers', 'companies', 'deals', 'outreach', 'contracts'] loop
        execute format('alter table public.%I add column if not exists workspace_id uuid', t);
        execute format('update public.%I set workspace_id = %L where workspace_id is null', t, default_workspace);
        execute format('alter table public.%I alter column workspace_id set default %L', t, default_workspace);
        execute format('alter table public.%I alter column workspace_id set not null', t);
        if not exists (select 1 from pg_constraint where conname = t || '_workspace_id_fkey') then
            execute format(
                'alter table public.%I add constraint %I foreign key (workspace_id) references public.workspaces(id) on delete cascade',
                t,
                t || '_workspace_id_fkey'
            );
        end if;
    end loop;
end $$;

create index if not exists idx_creators_workspace on public.creators (workspace_id, created_at desc);
create index if not exists idx_cosplayers_workspace on public.cosplayers (workspace_id, created_at desc);
create index if not exists idx_companies_workspace on public.companies (workspace_id, created_at desc);
create index if not exists idx_deals_workspace on public.deals (workspace_id, created_at desc);
create index if not exists idx_outreach_workspace on public.outreach (workspace_id, created_at desc);
create index if not exists idx_contracts_workspace on public.contracts (workspace_id, created_at desc);

-- Preserve access to migrated data in Default, and give existing admins
-- access to the additional Writers Den workspace.
insert into public.workspace_members (user_id, workspace_id)
select id, '00000000-0000-0000-0000-000000000001'
from public.users
on conflict do nothing;

insert into public.workspace_members (user_id, workspace_id)
select id, '00000000-0000-0000-0000-000000000002'
from public.users
where role = 'admin'
on conflict do nothing;

-- ------------------------------------------------------------
-- user_status — presence tracking per workspace
-- ------------------------------------------------------------
create table if not exists public.user_status (
    user_id text not null references public.users(id) on delete cascade,
    workspace_id uuid not null references public.workspaces(id) on delete cascade,
    status_override text check (status_override in ('active', 'inactive', 'invisible')),
    last_active_at timestamp with time zone not null default timezone('utc'::text, now()),
    updated_at timestamp with time zone not null default timezone('utc'::text, now()),
    primary key (user_id, workspace_id)
);

-- ------------------------------------------------------------
-- user_preferences — per-user settings per workspace
-- (notification toggles today; more preferences later)
-- ------------------------------------------------------------
create table if not exists public.user_preferences (
    user_id text not null references public.users(id) on delete cascade,
    workspace_id uuid not null references public.workspaces(id) on delete cascade,
    notify_deal_updates boolean not null default true,
    notify_contract_renewals boolean not null default true,
    notify_outreach_followups boolean not null default true,
    notify_weekly_digest boolean not null default false,
    updated_at timestamp with time zone not null default timezone('utc'::text, now()),
    primary key (user_id, workspace_id)
);

-- ------------------------------------------------------------
-- RLS for new tables
-- ------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.user_status enable row level security;
alter table public.user_preferences enable row level security;

create policy "workspaces select authenticated" on public.workspaces
    for select using (auth.uid() is not null);

create policy "user_status select authenticated" on public.user_status
    for select using (auth.uid() is not null);

create policy "user_status insert own" on public.user_status
    for insert with check (auth.uid()::text = user_id);

create policy "user_status update own" on public.user_status
    for update using (auth.uid()::text = user_id);

create policy "user_preferences select authenticated" on public.user_preferences
    for select using (auth.uid() is not null);

create policy "user_preferences insert own" on public.user_preferences
    for insert with check (auth.uid()::text = user_id);

create policy "user_preferences update own" on public.user_preferences
    for update using (auth.uid()::text = user_id);

-- ------------------------------------------------------------
-- Update existing RLS policies for RBAC
-- ------------------------------------------------------------

-- Update creators policies
drop policy if exists "creators full access" on public.creators;

create policy "creators select authenticated" on public.creators
    for select using (auth.uid() is not null);

create policy "creators insert admin" on public.creators
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "creators update admin" on public.creators
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "creators delete admin" on public.creators
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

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

-- Update outreach policies
drop policy if exists "outreach full access" on public.outreach;

create policy "outreach select authenticated" on public.outreach
    for select using (auth.uid() is not null);

create policy "outreach insert admin" on public.outreach
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "outreach update admin" on public.outreach
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "outreach delete admin" on public.outreach
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

-- Update contracts policies
drop policy if exists "contracts full access" on public.contracts;

create policy "contracts select authenticated" on public.contracts
    for select using (auth.uid() is not null);

create policy "contracts insert admin" on public.contracts
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "contracts update admin" on public.contracts
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "contracts delete admin" on public.contracts
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

-- Update companies policies
drop policy if exists "companies full access" on public.companies;

create policy "companies select authenticated" on public.companies
    for select using (auth.uid() is not null);

create policy "companies insert admin" on public.companies
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "companies update admin" on public.companies
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "companies delete admin" on public.companies
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

-- Update deals policies
drop policy if exists "deals full access" on public.deals;

create policy "deals select authenticated" on public.deals
    for select using (auth.uid() is not null);

create policy "deals insert admin" on public.deals
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "deals update admin" on public.deals
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "deals delete admin" on public.deals
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

-- ------------------------------------------------------------
-- Indexes for the derived columns the dashboard reads
-- ------------------------------------------------------------
create index if not exists idx_creators_name on public.creators (lower(creator_name));
create index if not exists idx_cosplayers_name on public.cosplayers (lower(creator_name));
create index if not exists idx_outreach_creator on public.outreach (creator_id);
create index if not exists idx_contracts_creator on public.contracts (creator_id);
create index if not exists idx_deals_creator on public.deals (creator_id);
create index if not exists idx_deals_company on public.deals (company_id);

-- ------------------------------------------------------------
-- custom_filters — saved creator filters (workspace-wide or personal)
-- ------------------------------------------------------------
create table if not exists public.custom_filters (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    visibility text not null default 'personal' check (visibility in ('org', 'personal')),
    conditions jsonb not null default '[]',
    workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id) on delete cascade,
    created_by text not null references public.users(id) on delete cascade,
    created_at timestamp with time zone not null default timezone('utc'::text, now()),
    updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.custom_filters enable row level security;

create policy "custom_filters select authenticated" on public.custom_filters
    for select using (
        auth.uid() is not null and (
            visibility = 'org' or
            created_by = (auth.jwt() ->> 'sub')
        )
    );

create policy "custom_filters insert owner-or-admin" on public.custom_filters
    for insert with check (
        auth.uid() is not null and (
            (visibility = 'org' and (auth.jwt() -> 'metadata' ->> 'role') = 'admin') or
            (visibility = 'personal' and created_by = (auth.jwt() ->> 'sub'))
        )
    );

create policy "custom_filters update owner-or-admin" on public.custom_filters
    for update using (
        auth.uid() is not null and (
            (visibility = 'org' and (auth.jwt() -> 'metadata' ->> 'role') = 'admin') or
            (visibility = 'personal' and created_by = (auth.jwt() ->> 'sub'))
        )
    );

create policy "custom_filters delete owner-or-admin" on public.custom_filters
    for delete using (
        auth.uid() is not null and (
            (visibility = 'org' and (auth.jwt() -> 'metadata' ->> 'role') = 'admin') or
            (visibility = 'personal' and created_by = (auth.jwt() ->> 'sub'))
        )
    );

create index if not exists idx_custom_filters_created_by on public.custom_filters (created_by);
create index if not exists idx_custom_filters_workspace on public.custom_filters (workspace_id, created_at desc);

-- ------------------------------------------------------------
-- companies — outreach tracking columns
-- ------------------------------------------------------------
alter table public.companies
    add column if not exists last_contacted date,
    add column if not exists next_meeting date;

-- ------------------------------------------------------------
-- company_contacts — contact people per company (one may be POC)
-- ------------------------------------------------------------
create table if not exists public.company_contacts (
    id text primary key default gen_random_uuid()::text,
    company_id text not null references public.companies(id) on delete cascade,
    name text not null,
    role text,
    email text,
    phone_number text,
    is_poc boolean not null default false,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.company_contacts enable row level security;

create policy "company_contacts select authenticated" on public.company_contacts
    for select using (auth.uid() is not null);

create policy "company_contacts insert admin" on public.company_contacts
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "company_contacts update admin" on public.company_contacts
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "company_contacts delete admin" on public.company_contacts
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create index if not exists idx_company_contacts_company on public.company_contacts (company_id);

-- ------------------------------------------------------------
-- dropdown_options — admin-editable option lists for enum fields
-- Backed by src/lib/dropdown-options.ts (DEFAULT_OPTIONS mirrors seed)
-- ------------------------------------------------------------
create table if not exists public.dropdown_options (
    id uuid primary key default gen_random_uuid(),
    field_key text not null,
    value text not null,
    sort_order integer not null default 0,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create unique index if not exists idx_dropdown_options_field_value
    on public.dropdown_options (field_key, lower(value));

create index if not exists idx_dropdown_options_field
    on public.dropdown_options (field_key, sort_order);

alter table public.dropdown_options enable row level security;

create policy "dropdown_options select authenticated" on public.dropdown_options
    for select using (auth.uid() is not null);

create policy "dropdown_options insert admin" on public.dropdown_options
    for insert with check (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "dropdown_options update admin" on public.dropdown_options
    for update using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create policy "dropdown_options delete admin" on public.dropdown_options
    for delete using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

-- Seed current hardcoded values (order matches today's forms).
insert into public.dropdown_options (field_key, value, sort_order) values
    ('creator_type', 'Individual', 0),
    ('creator_type', 'Agency', 1),
    ('creator_type', 'MCN', 2),
    ('creator_type', 'Brand', 3),
    ('creator_type', 'Studio', 4),
    ('niche', 'Cosplay', 0),
    ('niche', 'Fan Art / Illustration', 1),
    ('niche', 'AMV Editing', 2),
    ('niche', 'Anime Commentary / Review', 3),
    ('niche', 'Voice Acting / Dubbing', 4),
    ('niche', 'Anime News', 5),
    ('niche', 'Figure Collecting', 6),
    ('niche', 'Manga Content', 7),
    ('niche', 'Gaming + Anime', 8),
    ('niche', 'Anime Merch Reviews', 9),
    ('priority', 'High', 0),
    ('priority', 'Medium', 1),
    ('priority', 'Low', 2),
    ('assigned_manager', 'Jay Patel', 0),
    ('assigned_manager', 'Anurag Dwivedi', 1),
    ('interested_in_exclusive_mgmt', 'Yes', 0),
    ('interested_in_exclusive_mgmt', 'No', 1),
    ('interested_in_exclusive_mgmt', 'Maybe', 2),
    ('contact_method', 'Email', 0),
    ('contact_method', 'Instagram', 1),
    ('contact_method', 'X (Twitter)', 2),
    ('contact_method', 'WhatsApp', 3),
    ('contact_method', 'Other', 4),
    ('current_status', 'No Response', 0),
    ('current_status', 'Awaiting Reply', 1),
    ('current_status', 'Interested', 2),
    ('current_status', 'Not Interested', 3),
    ('current_status', 'Negotiating', 4),
    ('current_status', 'Signed', 5),
    ('current_status', 'On Hold', 6),
    ('outcome', 'Pending', 0),
    ('outcome', 'Signed', 1),
    ('outcome', 'Rejected', 2),
    ('outcome', 'No Response', 3),
    ('contract_type', 'Exclusive Management', 0),
    ('contract_type', 'Non-Exclusive Management', 1),
    ('contract_type', 'Brand Deal Only', 2),
    ('contract_type', 'Project-Based', 3),
    ('contract_type', 'Ambassadorship', 4),
    ('contract_status', 'Draft', 0),
    ('contract_status', 'Active', 1),
    ('contract_status', 'Renewed', 2),
    ('contract_status', 'Expired', 3),
    ('contract_status', 'Terminated', 4),
    ('exclusivity', 'Yes', 0),
    ('exclusivity', 'No', 1),
    ('campaign_status', 'Pitched', 0),
    ('campaign_status', 'Confirmed', 1),
    ('campaign_status', 'In Progress', 2),
    ('campaign_status', 'Completed', 3),
    ('campaign_status', 'Cancelled', 4),
    ('invoice_status', 'Not Sent', 0),
    ('invoice_status', 'Sent', 1),
    ('invoice_status', 'Overdue', 2),
    ('payment_status', 'Pending', 0),
    ('payment_status', 'Partial', 1),
    ('payment_status', 'Paid', 2)
on conflict do nothing;

-- Values are now data, not constraints. creator_type never had one.
alter table public.creators  drop constraint if exists creators_niche_check;
alter table public.creators  drop constraint if exists creators_interested_in_exclusive_mgmt_check;
alter table public.creators  drop constraint if exists creators_priority_check;
alter table public.outreach  drop constraint if exists outreach_contact_method_check;
alter table public.outreach  drop constraint if exists outreach_current_status_check;
alter table public.outreach  drop constraint if exists outreach_outcome_check;
alter table public.contracts drop constraint if exists contracts_contract_type_check;
alter table public.contracts drop constraint if exists contracts_exclusivity_check;
alter table public.contracts drop constraint if exists contracts_contract_status_check;
alter table public.deals     drop constraint if exists deals_campaign_status_check;
alter table public.deals     drop constraint if exists deals_invoice_status_check;
alter table public.deals     drop constraint if exists deals_payment_status_check;

-- ------------------------------------------------------------
-- table_view_prefs — per-user table view state
-- One row per (user, table_key). `prefs` holds the column layout:
--   { "order": ["email", "creator_name", ...] }
-- Read/written via getTableViewPrefs / saveTableViewPrefs.
-- Personal by definition — viewers may save their own layout.
-- ------------------------------------------------------------
create table if not exists public.table_view_prefs (
    user_id text not null references public.users(id) on delete cascade,
    table_key text not null,
    prefs jsonb not null default '{}'::jsonb,
    updated_at timestamp with time zone not null default timezone('utc'::text, now()),
    primary key (user_id, table_key)
);

alter table public.table_view_prefs enable row level security;

create policy "table_view_prefs select own" on public.table_view_prefs
    for select using (auth.uid()::text = user_id);

create policy "table_view_prefs insert own" on public.table_view_prefs
    for insert with check (auth.uid()::text = user_id);

create policy "table_view_prefs update own" on public.table_view_prefs
    for update using (auth.uid()::text = user_id);

create policy "table_view_prefs delete own" on public.table_view_prefs
    for delete using (auth.uid()::text = user_id);

-- ------------------------------------------------------------
-- audit_logs — immutable trail of workspace changes
-- Written by server actions via src/lib/audit.ts.
-- ------------------------------------------------------------
create table if not exists public.audit_logs (
    id text primary key default gen_random_uuid()::text,
    actor_id text references public.users(id) on delete set null,
    actor_name text not null default 'Unknown user',
    action text not null check (action in ('create', 'update', 'delete', 'import')),
    entity_type text not null,
    entity_id text,
    entity_label text,
    changes jsonb not null default '{}'::jsonb,
    workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id) on delete cascade,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs select admin" on public.audit_logs;
create policy "audit_logs select admin" on public.audit_logs
    for select using (
        auth.uid() is not null and
        (auth.jwt() -> 'metadata' ->> 'role') = 'admin'
    );

create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_entity_type on public.audit_logs (entity_type, created_at desc);
create index if not exists idx_audit_logs_actor_id on public.audit_logs (actor_id, created_at desc);
create index if not exists idx_audit_logs_workspace on public.audit_logs (workspace_id, created_at desc);
