import "server-only";
import type { CompanyContext } from "@/lib/workspace";
import type { FieldLead } from "@/components/field/field-client";

export const LEAD_COLUMNS = "id, company_name, full_name, phone_e164, whatsapp_e164, area, address, field_status, field_segment, lat, lng, place_id, next_follow_up_on, owner_back_at, needs_confirm";

/** Field leads the viewer can see (the existing lead permissions apply: reps see their own). */
const baseQuery = (ctx: CompanyContext, includeLost: boolean, count: boolean): FieldQuery => {
  let q = ctx.supabase.from("contacts").select(LEAD_COLUMNS, count ? { count: "exact" } : undefined).eq("organization_id", ctx.company.id).not("field_status", "is", null);
  if (!includeLost) q = q.neq("field_status", "lost");
  return q;
};
// The Supabase query builder type is too deep for the compiler to follow through a callback; filters are plain PostgREST calls.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FieldQuery = any;

/**
 * Field leads the viewer can see (the existing lead permissions apply: reps see their own). `narrow` adds
 * filters in the database so pages read only what they show; `max` caps the result. The database returns
 * at most 1,000 rows per request, so bigger results are read in pages.
 */
export async function loadFieldLeads(ctx: CompanyContext, opts: { includeLost?: boolean; narrow?: (q: FieldQuery) => FieldQuery; max?: number; skipExpire?: boolean } = {}): Promise<FieldLead[]> {
  if (!opts.skipExpire) await ctx.supabase.rpc("expire_google_coords", { p_org: ctx.company.id }); // Google pins are kept at most 30 days
  const PAGE = 1000, MAX = Math.min(opts.max ?? 15000, 15000);
  const query = (count = false) => {
    const q = (opts.narrow ?? ((x: FieldQuery) => x))(baseQuery(ctx, Boolean(opts.includeLost), count));
    return q.order("next_follow_up_on", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id");
  };
  const first = await query(true).range(0, Math.min(PAGE, MAX) - 1);
  const rows = [...((first.data ?? []) as FieldLead[])];
  const more = Math.ceil(Math.min(first.count ?? 0, MAX) / PAGE) - 1;
  if (more > 0) {
    const pages = await Promise.all(Array.from({ length: more }, (_, i) => query().range((i + 1) * PAGE, Math.min((i + 2) * PAGE, MAX) - 1)));
    for (const p of pages) rows.push(...((p.data ?? []) as FieldLead[]));
  }
  return rows.map((l) => ({ ...l, lat: l.lat === null ? null : Number(l.lat), lng: l.lng === null ? null : Number(l.lng) }));
}

/** Distinct areas of the company's field leads, for the area filter (row-level security applies: reps see their own). */
export async function loadFieldAreas(ctx: CompanyContext): Promise<string[]> {
  const { data } = await ctx.supabase.rpc("field_areas", { p_org: ctx.company.id });
  return ((data ?? []) as string[]).filter(Boolean);
}

/** Monday of this week (India), as YYYY-MM-DD. */
export function weekStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}
