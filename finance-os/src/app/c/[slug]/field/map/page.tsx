import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompanyContext } from "@/lib/workspace";
import { todayInBusinessTz } from "@/domain/dates";
import { designFor } from "@/domain/design";
import { PageHead } from "@/components/dp/shell";
import { FieldMap } from "@/components/field/field-client";
import { loadFieldLeads, type FieldQuery } from "@/lib/field-data";
import { FieldTabs } from "../tabs";

export const metadata: Metadata = { title: "Field map" };

/** Map of all field leads, pins coloured by status. Without a Maps key it shows the list with Google Maps links. */
export default async function FieldMapPage({ params, searchParams }: PageProps<"/c/[slug]/field/map">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(slug);
  if (!ctx.can("crm.write")) notFound();
  // The map shows only leads with a pin; the rest are counted.
  const [leads, unpinned] = await Promise.all([
    loadFieldLeads(ctx, { includeLost: true, narrow: (q: FieldQuery) => q.not("lat", "is", null) }),
    ctx.supabase.from("contacts").select("id", { count: "exact", head: true }).eq("organization_id", ctx.company.id).not("field_status", "is", null).is("lat", null).then((r) => r.count ?? 0),
  ]);
  const areas = [...new Set(leads.map((l) => l.area).filter(Boolean) as string[])].sort();
  return (
    <>
      <PageHead own={designFor(slug).own} treat="Field sales" title="Map" tag="Bengaluru." />
      <FieldTabs slug={slug} current="/map" note={sp.note} />
      {unpinned > 0 && <div style={{ fontSize: 13, color: "#6B6B6B", marginBottom: 10 }}>{unpinned} leads have no pin yet (they get one at the first check-in) and are not on the map. Find them under Leads.</div>}
      <FieldMap slug={slug} leads={leads} today={todayInBusinessTz()} areas={areas} />
    </>
  );
}
