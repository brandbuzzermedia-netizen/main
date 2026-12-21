import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompanyContext } from "@/lib/workspace";
import { todayInBusinessTz } from "@/domain/dates";
import { designFor } from "@/domain/design";
import { PageHead } from "@/components/dp/shell";
import { NearMeList } from "@/components/field/field-client";
import { FIELD_STATUSES, SEGMENT_LABEL, SEGMENTS, STATUS_LABEL } from "@/lib/field-sales";
import { loadFieldAreas, loadFieldLeads, type FieldQuery } from "@/lib/field-data";
import { FieldTabs } from "../tabs";

export const metadata: Metadata = { title: "Field leads" };

const sel = { minHeight: 44, border: "1px solid #E4E0D6", borderRadius: 10, padding: "8px 10px", fontSize: 15, background: "#fff", width: "100%" } as const;

/** All field leads with filters (segment, status, area, follow-ups due) and Near me. */
export default async function FieldLeads({ params, searchParams }: PageProps<"/c/[slug]/field/leads">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(slug);
  if (!ctx.can("crm.write")) notFound();
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const f = { segment: one(sp.segment), status: one(sp.status), area: one(sp.area), due: one(sp.due) === "1", q: one(sp.q).trim().toLowerCase() };
  const today = todayInBusinessTz();
  // Filters run in the database. Without a filter the phone gets the first 300 leads plus every lead with a pin (for Near me).
  const filtered = Boolean(f.segment || f.status || f.area || f.due || f.q);
  const term = f.q.replace(/[%_,()*\\]/g, " ").trim();
  const narrow = (q: FieldQuery) => {
    if (f.segment) q = q.eq("field_segment", f.segment);
    if (f.status) q = q.eq("field_status", f.status);
    if (f.area) q = q.eq("area", f.area);
    if (f.due) q = q.lte("next_follow_up_on", today);
    if (term) q = q.or(`company_name.ilike.%${term}%,full_name.ilike.%${term}%,phone_e164.ilike.%${term}%,area.ilike.%${term}%`);
    return q;
  };
  const [areas, total, leads, pinned] = await Promise.all([
    loadFieldAreas(ctx),
    ctx.supabase.from("contacts").select("id", { count: "exact", head: true }).eq("organization_id", ctx.company.id).not("field_status", "is", null).neq("field_status", "lost").then((r) => r.count ?? 0),
    loadFieldLeads(ctx, filtered ? { includeLost: f.status === "lost", narrow } : { max: 300 }),
    filtered ? Promise.resolve([]) : loadFieldLeads(ctx, { skipExpire: true, narrow: (q: FieldQuery) => q.not("lat", "is", null) }),
  ]);
  const seen = new Set(leads.map((l) => l.id));
  const sent = filtered ? leads : [...pinned.filter((l) => !seen.has(l.id)), ...leads];
  return (
    <>
      <PageHead own={designFor(slug).own} treat="Field sales" title="Leads" tag={filtered ? `${leads.length} found.` : `${total} leads.`} />
      <FieldTabs slug={slug} current="/leads" note={sp.note} />
      <form method="get" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8, marginBottom: 12 }}>
        <input name="q" defaultValue={f.q} placeholder="Search name, phone, area" aria-label="Search" style={{ ...sel, gridColumn: "1 / -1" }} />
        <select name="segment" defaultValue={f.segment} aria-label="Segment" style={sel}><option value="">All segments</option>{SEGMENTS.map((s) => <option key={s} value={s}>{SEGMENT_LABEL[s]}</option>)}</select>
        <select name="status" defaultValue={f.status} aria-label="Status" style={sel}><option value="">All open</option>{FIELD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
        <select name="area" defaultValue={f.area} aria-label="Area" style={sel}><option value="">All areas</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        <label style={{ ...sel, display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" name="due" value="1" defaultChecked={f.due} style={{ width: 20, height: 20 }} />Due today</label>
        <button style={{ ...sel, background: "#141414", color: "#fff", fontWeight: 700, border: 0 }}>Filter</button>
      </form>
      <NearMeList leads={sent} slug={slug} empty={<div style={{ padding: "16px 0", color: "#6B6B6B" }}>No leads here yet. Tap <a href={`/c/${slug}/field/leads/new`}>+ Add</a> or <a href={`/c/${slug}/field/import`}>Bulk add</a>.</div>} />
    </>
  );
}
