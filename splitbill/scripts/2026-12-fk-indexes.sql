-- 2026-12: cover the two foreign keys the Supabase performance advisor flagged as unindexed.
-- (Applied to the live project as migration index_member_claims_decided_by_and_members_merged_into.)
-- The ten "unused" indexes the advisor also lists are all foreign-key covering indexes on small tables;
-- they stay, since dropping them would bring back the unindexed-FK warning and slow cascading deletes.
create index if not exists idx_member_claims_decided_by on public.member_claims (decided_by);
create index if not exists idx_members_merged_into on public.members (merged_into);
