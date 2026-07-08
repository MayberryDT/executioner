-- Tighten user-data RLS policies to authenticated owner-scoped access.

alter table public.buckets enable row level security;
alter table public.outcomes enable row level security;
alter table public.checklist_items enable row level security;
alter table public.constraint_markers enable row level security;
alter table public.playbooks enable row level security;
alter table public.profiles enable row level security;
alter table public.account_access enable row level security;

drop policy if exists "Allow all access to buckets" on public.buckets;
drop policy if exists "Users can view own buckets" on public.buckets;
drop policy if exists "Users can insert own buckets" on public.buckets;
drop policy if exists "Users can update own buckets" on public.buckets;
drop policy if exists "Users can delete own buckets" on public.buckets;

create policy "Authenticated users can view own buckets"
on public.buckets for select
to authenticated
using (user_id = auth.uid());

create policy "Authenticated users can insert own buckets"
on public.buckets for insert
to authenticated
with check (user_id = auth.uid());

create policy "Authenticated users can update own buckets"
on public.buckets for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Authenticated users can delete own buckets"
on public.buckets for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "Allow all access to outcomes" on public.outcomes;
drop policy if exists "Users can manage their own outcomes" on public.outcomes;

create policy "Authenticated users can view own outcomes"
on public.outcomes for select
to authenticated
using (user_id = auth.uid());

create policy "Authenticated users can insert own outcomes"
on public.outcomes for insert
to authenticated
with check (user_id = auth.uid());

create policy "Authenticated users can update own outcomes"
on public.outcomes for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Authenticated users can delete own outcomes"
on public.outcomes for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "Allow all access to checklist_items" on public.checklist_items;
drop policy if exists "Users can manage their own checklist_items" on public.checklist_items;

create policy "Authenticated users can view own checklist items"
on public.checklist_items for select
to authenticated
using (
  exists (
    select 1 from public.outcomes
    where outcomes.id = checklist_items.outcome_id
      and outcomes.user_id = auth.uid()
  )
);

create policy "Authenticated users can insert own checklist items"
on public.checklist_items for insert
to authenticated
with check (
  exists (
    select 1 from public.outcomes
    where outcomes.id = checklist_items.outcome_id
      and outcomes.user_id = auth.uid()
  )
);

create policy "Authenticated users can update own checklist items"
on public.checklist_items for update
to authenticated
using (
  exists (
    select 1 from public.outcomes
    where outcomes.id = checklist_items.outcome_id
      and outcomes.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.outcomes
    where outcomes.id = checklist_items.outcome_id
      and outcomes.user_id = auth.uid()
  )
);

create policy "Authenticated users can delete own checklist items"
on public.checklist_items for delete
to authenticated
using (
  exists (
    select 1 from public.outcomes
    where outcomes.id = checklist_items.outcome_id
      and outcomes.user_id = auth.uid()
  )
);

drop policy if exists "Allow all access to constraint_markers" on public.constraint_markers;
drop policy if exists "Users can manage their own constraint_markers" on public.constraint_markers;

create policy "Authenticated users can view own constraint markers"
on public.constraint_markers for select
to authenticated
using (user_id = auth.uid());

create policy "Authenticated users can insert own constraint markers"
on public.constraint_markers for insert
to authenticated
with check (user_id = auth.uid());

create policy "Authenticated users can update own constraint markers"
on public.constraint_markers for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Authenticated users can delete own constraint markers"
on public.constraint_markers for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "Allow all access to playbooks" on public.playbooks;
drop policy if exists "Users can manage their own playbooks" on public.playbooks;

create policy "Authenticated users can view own playbooks"
on public.playbooks for select
to authenticated
using (user_id = auth.uid());

create policy "Authenticated users can insert own playbooks"
on public.playbooks for insert
to authenticated
with check (user_id = auth.uid());

create policy "Authenticated users can update own playbooks"
on public.playbooks for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Authenticated users can delete own playbooks"
on public.playbooks for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Authenticated users can view own profile"
on public.profiles for select
to authenticated
using (id = auth.uid());

create policy "Authenticated users can insert own profile"
on public.profiles for insert
to authenticated
with check (id = auth.uid());

create policy "Authenticated users can update own profile"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke all on public.account_access from anon, authenticated;
grant select, insert, update, delete on public.account_access to service_role;
