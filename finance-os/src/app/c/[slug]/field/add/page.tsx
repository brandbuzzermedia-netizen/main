import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompanyContext } from "@/lib/workspace";
import { designFor } from "@/domain/design";
import { PageHead } from "@/components/dp/shell";
import { bigPrimary } from "@/components/field/field-client";
import { importMapsCsvAction } from "../../leads/maps-csv/actions";
import { Box, FieldTabs } from "../tabs";

export const metadata: Metadata = { title: "Add leads by CSV" };

/** The one way to add field leads: upload a CSV (or paste rows). They land on the field list as To visit. */
export default async function AddCsv({ params, searchParams }: PageProps<"/c/[slug]/field/add">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(slug);
  if (!ctx.can("crm.write")) notFound();
  return (
    <>
      <PageHead own={designFor(slug).own} treat="Field sales" title="Add leads" tag="Upload a CSV." />
      <FieldTabs slug={slug} current="/add" note={sp.note} />
      <Box title="Upload a CSV">
        <form action={importMapsCsvAction.bind(null, slug)} style={{ display: "grid", gap: 12 }}>
          <input type="hidden" name="back" value="field" /><input type="hidden" name="to_field" value="on" />
          <div style={{ fontSize: 14, lineHeight: 1.55, color: "#444" }}>
            First row is the header. Columns it understands: <b>Business / Title / Name</b> (needed), Phone, Address (or Street, Area, City),
            Industry or Category, Rating, Reviews, Website, Google Maps link, Place ID, Latitude, Longitude. Each business needs a phone, an address or a map pin.
            Businesses already in the OS (same phone or Google place ID) are skipped.
          </div>
          <label style={{ fontSize: 14, display: "grid", gap: 6 }}>CSV file<input type="file" name="file" accept=".csv,text/csv" style={{ fontSize: 15 }} /></label>
          <label style={{ fontSize: 14, display: "grid", gap: 6 }}>Or paste rows (from Google Sheets or Excel)
            <textarea name="text" rows={6} placeholder={"Business,Phone,Address,Area,Industry\nShine Car Detailing,9845012345,\"27th Main, HSR Layout\",HSR Layout,Car detailing / wash"}
              style={{ width: "100%", border: "1px solid #E4E0D6", borderRadius: 10, padding: 12, fontSize: 14, fontFamily: "var(--font-mono), monospace", boxSizing: "border-box" }} />
          </label>
          <button style={{ ...bigPrimary, width: "100%" }}>Add leads</button>
          <div style={{ fontSize: 12.5, color: "#6B6B6B" }}>New leads start as To visit. Change their status on each lead; the deal moves along the pipeline by itself.</div>
        </form>
      </Box>
    </>
  );
}
