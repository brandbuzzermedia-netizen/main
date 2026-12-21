"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCompanyContext } from "@/lib/workspace";
import { MAPS_COLUMN_LABELS, planMapsImport } from "@/lib/maps-import";

/**
 * A business list exported from Google Maps (CSV or pasted rows) -> this company's leads, with the map pin so
 * they show on the field map. Businesses already in the OS (same phone or Google place ID) are skipped.
 */
export async function importMapsCsvAction(slug: string, fd: FormData) {
  const ctx = await getCompanyContext(slug);
  if (!ctx.can("crm.write")) throw new Error("Not allowed");
  const field = fd.get("back") === "field";
  const back = (note: string) => redirect(`/c/${slug}/${field ? "field/add" : "leads/maps-csv"}?note=${encodeURIComponent(note)}`);
  const file = fd.get("file");
  if (file instanceof File && file.size > 5_000_000) back("That file is over 5 MB. Split it into smaller files.");
  const text = file instanceof File && file.size > 0 ? await file.text() : String(fd.get("text") ?? "");
  if (!text.trim()) back("Choose the CSV file from your Google Maps tool, or paste the rows.");
  const plan = planMapsImport(text);
  if (!plan.mapped.name) back("No business name column found. The first row must be the header, with a column like Title, Name or Business name.");
  if (!plan.rows.length) back(`Nothing to add: ${plan.invalid} row(s) had no business name, or no phone, address or map pin.`);
  const toField = fd.get("to_field") === "on";

  // Skip businesses already in this company, by phone or Google place ID.
  const phones = [...new Set(plan.rows.map((r) => r.phone_e164).filter(Boolean) as string[])];
  const pids = [...new Set(plan.rows.map((r) => r.place_id).filter(Boolean) as string[])];
  const havePhone = new Set<string>(), havePlace = new Set<string>();
  for (let i = 0; i < phones.length; i += 200) {
    const { data } = await ctx.supabase.from("contacts").select("phone_e164").eq("organization_id", ctx.company.id).in("phone_e164", phones.slice(i, i + 200));
    (data ?? []).forEach((r) => havePhone.add(r.phone_e164 as string));
  }
  for (let i = 0; i < pids.length; i += 200) {
    const { data } = await ctx.supabase.from("contacts").select("place_id").eq("organization_id", ctx.company.id).in("place_id", pids.slice(i, i + 200));
    (data ?? []).forEach((r) => havePlace.add(r.place_id as string));
  }
  const fresh = plan.rows.filter((r) => !(r.phone_e164 && havePhone.has(r.phone_e164)) && !(r.place_id && havePlace.has(r.place_id)));
  const now = new Date().toISOString();
  let added = 0;
  for (let i = 0; i < fresh.length; i += 500) {
    const { data, error } = await ctx.supabase.from("contacts").insert(fresh.slice(i, i + 500).map((r) => ({
      organization_id: ctx.company.id, owner_id: ctx.userId, ...r, source: field ? "CSV import" : "Google Maps", lead_status: "new",
      consent_basis: "legitimate_interest", consent_at: now,
      consent_note: `Business list (${field ? "CSV import" : "Google Maps"}, B2B). Calls, visits and email only; WhatsApp only after they opt in.`,
      field_status: toField ? "to_visit" : null,
    }))).select("id");
    if (error) back(`Stopped after ${added} leads: ${error.message}`);
    added += data?.length ?? 0;
  }
  revalidatePath(`/c/${slug}`, "layout");
  const cols = Object.entries(plan.mapped).map(([k, h]) => `${MAPS_COLUMN_LABELS[k as keyof typeof MAPS_COLUMN_LABELS]} ← "${h}"`).join(", ");
  const skipped = plan.rows.length - fresh.length;
  redirect(`/c/${slug}/${field ? "field/leads?" : `leads?source=${encodeURIComponent("Google Maps")}&`}note=${encodeURIComponent(
    `Added ${added} lead(s)${field ? " to the field list" : ` from Google Maps${toField ? ", also on the field visit list" : ""}`}.`
    + (skipped ? ` ${skipped} already in the OS were skipped.` : "") + (plan.duplicatesInFile ? ` ${plan.duplicatesInFile} repeated in the file.` : "")
    + (plan.invalid ? ` ${plan.invalid} row(s) had no name, or no phone, address or pin.` : "") + ` Columns used: ${cols}.`)}`);
}
