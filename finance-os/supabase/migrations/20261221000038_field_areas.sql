-- Distinct areas of a company's field leads, for the area filter (one query instead of reading every lead).
create index if not exists contacts_field_area_idx on public.contacts (organization_id, area) where field_status is not null;
create or replace function public.field_areas(p_org uuid) returns setof text
language sql stable security invoker set search_path = public as $$
  select distinct area from public.contacts where organization_id = p_org and field_status is not null and area is not null order by 1
$$;
revoke all on function public.field_areas(uuid) from public, anon;
grant execute on function public.field_areas(uuid) to authenticated;

-- The 30-day Google pin check runs when field lists load; keep it to the few rows that have a Google pin.
create index if not exists contacts_google_coords_idx on public.contacts (organization_id, coords_fetched_at) where coords_fetched_at is not null;
