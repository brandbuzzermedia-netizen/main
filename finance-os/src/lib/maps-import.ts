import { parseCsv } from "@/integrations/swipe/csv";
import { toE164 } from "@/lib/lead-import";
import { segmentOf, type Segment } from "@/lib/field-sales";

/**
 * Reads a business list exported from Google Maps by any extractor or scraper tool (CSV, or rows pasted
 * from a spreadsheet). Column names differ between tools, so common names are matched case-insensitively.
 * A row needs a business name and some way to reach it (phone, address or a map pin).
 */

const SYN: Record<string, string[]> = {
  name: ["title", "name", "business name", "place name", "company", "company name", "business"],
  phone: ["phone", "phone number", "phone unformatted", "international phone", "international phone number", "mobile", "contact number", "telephone"],
  address: ["address", "full address", "formatted address", "street address"],
  street: ["street"],
  area: ["neighborhood", "neighbourhood", "area", "locality", "sublocality"],
  city: ["city", "town"],
  category: ["category name", "category", "categories", "main category", "type", "business type", "industry", "segment"],
  rating: ["total score", "rating", "stars", "average rating", "google rating"],
  reviews: ["reviews count", "reviews", "review count", "number of reviews", "user ratings total", "total reviews"],
  website: ["website", "site", "web", "website url"],
  url: ["url", "google maps url", "maps url", "link", "place url", "google maps link", "maps link"],
  place_id: ["place id", "placeid", "google place id"],
  lat: ["latitude", "lat", "location lat"],
  lng: ["longitude", "lng", "lon", "long", "location lng"],
};
type Col = keyof typeof SYN;
export const MAPS_COLUMN_LABELS: Record<Col, string> = { name: "Business", phone: "Phone", address: "Address", street: "Street", area: "Area", city: "City", category: "Category",
  rating: "Rating", reviews: "Reviews", website: "Website", url: "Maps link", place_id: "Place ID", lat: "Latitude", lng: "Longitude" };

export type MapsRow = {
  company_name: string; full_name: string; phone_e164: string | null; address: string | null; area: string | null;
  lat: number | null; lng: number | null; place_id: string | null; field_segment: Segment; notes: string | null;
};
export type MapsPlan = { rows: MapsRow[]; total: number; invalid: number; duplicatesInFile: number; mapped: Partial<Record<Col, string>> };

/** "phoneUnformatted", "location/lat", "Place_ID" -> "phone unformatted", "location lat", "place id". */
export const normHeader = (h: string) => h.trim().replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim();
const httpUrl = (s: string) => (/^https?:\/\/\S+$/i.test(s) && s.length <= 500 ? s : null);

export function planMapsImport(text: string, maxRows = 5000): MapsPlan {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const tsv = firstLine.includes("\t") && !firstLine.includes(",");
  const all = (tsv ? text.split(/\r?\n/).map((l) => l.split("\t")) : parseCsv(text)).filter((r) => r.some((c) => c.trim() !== ""));
  const [header = [], ...body] = all;
  const idx: Partial<Record<Col, number>> = {};
  const mapped: Partial<Record<Col, string>> = {};
  header.forEach((h, i) => {
    const n = normHeader(h);
    const c = (Object.keys(SYN) as Col[]).find((k) => idx[k] === undefined && SYN[k].includes(n));
    if (c) { idx[c] = i; mapped[c] = h.trim(); }
  });
  const get = (r: string[], c: Col) => (idx[c] === undefined ? "" : (r[idx[c]!] ?? "").trim());
  const seen = new Set<string>();
  const rows: MapsRow[] = [];
  let invalid = 0, dup = 0;
  for (const r of body.slice(0, maxRows)) {
    const name = get(r, "name").slice(0, 200);
    const phone = toE164(get(r, "phone"));
    const lat = Number(get(r, "lat")), lng = Number(get(r, "lng"));
    const pin = get(r, "lat") !== "" && get(r, "lng") !== "" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
    const city = get(r, "city");
    const address = (get(r, "address") || [get(r, "street"), get(r, "area"), city].filter(Boolean).join(", ")).slice(0, 500) || null;
    if (!name || (!phone && !address && !pin)) { invalid++; continue; }
    const placeId = get(r, "place_id").slice(0, 300) || null;
    const key = placeId ? `p:${placeId}` : phone ? `t:${phone}` : `n:${name.toLowerCase()}|${(address ?? "").toLowerCase()}`;
    if (seen.has(key) || (phone && seen.has(`t:${phone}`))) { dup++; continue; }
    seen.add(key); if (phone) seen.add(`t:${phone}`);
    const category = get(r, "category").slice(0, 120);
    const rating = Number(get(r, "rating")), reviews = Number(get(r, "reviews").replace(/[^\d]/g, ""));
    const notes = [
      category ? `Category: ${category}` : null,
      Number.isFinite(rating) && rating > 0 && rating <= 5 ? `Google rating ${rating}${reviews ? ` (${reviews} reviews)` : ""}` : null,
      httpUrl(get(r, "website")) ? `Website: ${get(r, "website")}` : null,
      httpUrl(get(r, "url")) ? `Google Maps: ${get(r, "url")}` : null,
    ].filter(Boolean).join("\n");
    rows.push({
      company_name: name, full_name: name, phone_e164: phone, address, area: (get(r, "area") || city).slice(0, 120) || null,
      lat: pin ? Number(lat.toFixed(6)) : null, lng: pin ? Number(lng.toFixed(6)) : null, place_id: placeId,
      field_segment: segmentOf(category || name), notes: notes || null,
    });
  }
  return { rows, total: Math.min(body.length, maxRows), invalid, duplicatesInFile: dup, mapped };
}
