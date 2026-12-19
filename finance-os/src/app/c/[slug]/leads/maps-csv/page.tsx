import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompanyContext } from "@/lib/workspace";
import { designFor } from "@/domain/design";
import { PageHead } from "@/components/dp/shell";
import { Btn, Card } from "@/components/dp/ui";
import { C } from "@/components/dp/theme";
import { importMapsCsvAction } from "./actions";

export const metadata: Metadata = { title: "Import Google Maps list" };

/** Upload the CSV from a Google Maps extractor; the businesses become leads with their map pins. */
export default async function MapsCsvPage({ params, searchParams }: PageProps<"/c/[slug]/leads/maps-csv">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(slug);
  if (!ctx.can("crm.write")) notFound();
  const d = designFor(slug);
  return (
    <>
      <PageHead own={d.own} treat={d.treat} title="Google Maps list" tag="Upload and go." right={<Btn href={`/c/${slug}/leads`}>All leads</Btn>} />
      {typeof sp.note === "string" && <div role="status" style={{ background: "#FDECEC", border: `1px solid ${C.line}`, borderRadius: 6, padding: "10px 14px", marginBottom: 16, fontSize: 14 }}>{sp.note}</div>}
      <Card title="Upload the CSV from your Google Maps tool">
        <form action={importMapsCsvAction.bind(null, slug)} style={{ display: "grid", gap: 14, maxWidth: 720 }}>
          <div style={{ fontSize: 14, lineHeight: 1.55, color: C.body }}>
            Export the businesses from your Google Maps extractor as CSV and upload it here. The first row must be the header.
            Columns it understands: <b>Title / Name</b> (needed), Phone, Address (or Street, Area, City), Category, Rating, Reviews, Website,
            Google Maps link, Place ID, Latitude, Longitude. Every business needs a phone, an address or a map pin.
          </div>
          <label style={{ fontSize: 14, display: "grid", gap: 6 }}>CSV file<input type="file" name="file" accept=".csv,text/csv" style={{ fontSize: 15 }} /></label>
          <label style={{ fontSize: 14, display: "grid", gap: 6 }}>Or paste the rows (from Google Sheets or Excel)
            <textarea name="text" rows={6} placeholder={"Title,Phone,Address,Category,Latitude,Longitude\nShine Car Detailing,9845012345,\"HSR Layout, Bengaluru\",Car detailing service,12.9116,77.6474"}
              style={{ width: "100%", border: `1px solid ${C.btnLine}`, borderRadius: 4, padding: 10, fontSize: 13.5, fontFamily: "var(--font-mono), monospace", boxSizing: "border-box" }} />
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14.5 }}>
            <input type="checkbox" name="to_field" defaultChecked style={{ width: 20, height: 20 }} /> Also put them on the field visit list and map (To visit)
          </label>
          <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
            Businesses already in the OS (same phone or Google place ID) are skipped. Leads are saved as B2B business contacts: calls, visits and email;
            WhatsApp only after they opt in. Rating, reviews, website and the Maps link go into the lead&apos;s notes.
          </div>
          <div><Btn primary>Import leads</Btn></div>
        </form>
      </Card>
    </>
  );
}
