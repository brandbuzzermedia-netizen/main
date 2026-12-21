"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { formatKm, navigateUrl, OUTCOME_LABEL, OUTCOMES, STATUS_COLOUR, STATUS_LABEL, type FieldStatus, type Point, type Segment } from "@/lib/field-sales";
import { BENGALURU, getPosition, hasMapsKey, loadMaps, type Fix, type GoogleNS } from "./maps";

export type FieldLead = {
  id: string; company_name: string | null; full_name: string; phone_e164: string | null; whatsapp_e164: string | null; area: string | null; address: string | null;
  field_status: FieldStatus; field_segment: Segment | null; lat: number | null; lng: number | null; place_id: string | null; next_follow_up_on: string | null; owner_back_at: string | null; needs_confirm?: boolean;
};

const ink = "#141414", muted = "#6B6B6B", line = "#E4E0D6";
/** Big, thumb-friendly controls. */
export const big: CSSProperties = { minHeight: 48, borderRadius: 10, fontSize: 15.5, fontWeight: 700, padding: "12px 16px", border: `1px solid ${line}`, background: "#fff", color: ink, textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", fontFamily: "inherit", boxSizing: "border-box" };
export const bigPrimary: CSSProperties = { ...big, background: "var(--co-btn)", color: "#fff", border: 0 };
const field: CSSProperties = { width: "100%", minHeight: 46, border: `1px solid ${line}`, borderRadius: 10, padding: "10px 12px", fontSize: 16, background: "#fff", boxSizing: "border-box", fontFamily: "inherit" };

export function StatusChip({ s }: { s: FieldStatus }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: STATUS_COLOUR[s] }}><span style={{ width: 9, height: 9, borderRadius: "50%", background: STATUS_COLOUR[s] }} />{STATUS_LABEL[s]}</span>;
}
const name = (l: FieldLead) => l.company_name || l.full_name;

// ---- Live details from Google (shown, never stored) ----

export type LivePlace = { name: string; address: string | null; phone: string | null; lat: number | null; lng: number | null };
const liveCache = new Map<string, Promise<LivePlace | null>>();
/** Name, address and phone of a Google place, fetched live for display. Google's terms do not allow storing them. */
export function livePlace(placeId: string): Promise<LivePlace | null> {
  if (!hasMapsKey()) return Promise.resolve(null);
  if (!liveCache.has(placeId)) {
    liveCache.set(placeId, loadMaps().then(async (google: GoogleNS) => {
      const { Place } = await google.maps.importLibrary("places");
      const p = new Place({ id: placeId });
      await p.fetchFields({ fields: ["displayName", "formattedAddress", "nationalPhoneNumber", "location"] });
      return { name: String(p.displayName ?? ""), address: p.formattedAddress ?? null, phone: p.nationalPhoneNumber ?? null, lat: p.location?.lat() ?? null, lng: p.location?.lng() ?? null };
    }).catch(() => null));
  }
  return liveCache.get(placeId)!;
}

/** A lead's name; for places added from Google and not yet confirmed, the live Google name. */
export function LeadName({ l }: { l: FieldLead }) {
  const [live, setLive] = useState<string | null>(null);
  useEffect(() => {
    if (!l.needs_confirm || !l.place_id) return;
    let on = true;
    void livePlace(l.place_id).then((p) => { if (on && p?.name) setLive(p.name); });
    return () => { on = false; };
  }, [l.needs_confirm, l.place_id]);
  if (!l.needs_confirm) return <>{name(l)}</>;
  return <>{live ?? "Google place"}<span style={{ fontSize: 11.5, fontWeight: 600, color: "#B06000", marginLeft: 6 }}>to confirm</span></>;
}

// ---- Check-in ----

/** Tap "Check in": the phone's location is read, then one tap on what happened logs the visit. */
export function CheckIn({ action, startOpen = false }: { action: (fd: FormData) => Promise<void>; startOpen?: boolean }) {
  const [state, setState] = useState<"idle" | "locating" | "ready">(startOpen ? "ready" : "idle");
  const [fix, setFix] = useState<Fix | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const locate = () => {
    setState("locating"); setErr("");
    getPosition().then((f) => { setFix(f); setState("ready"); }).catch((e: Error) => { setErr(e.message); setState("ready"); });
  };
  if (state === "idle") return <button type="button" onClick={locate} style={{ ...bigPrimary, width: "100%", minHeight: 56, fontSize: 17 }}>Check in here</button>;
  return (
    <form action={(fd) => start(() => action(fd))} style={{ display: "flex", flexDirection: "column", gap: 10, border: `2px solid var(--co-btn)`, borderRadius: 12, padding: 14, background: "#fff" }}>
      <div style={{ fontSize: 13.5, color: err ? "#B42318" : muted }} role="status">
        {state === "locating" ? "Getting your location…" : fix ? `Location captured (±${Math.round(fix.accuracy)} m), ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : err ? `${err} You can still log the visit without it.` : <button type="button" onClick={locate} style={{ ...big, minHeight: 40 }}>Add my location</button>}
      </div>
      <input type="hidden" name="lat" value={fix?.lat ?? ""} /><input type="hidden" name="lng" value={fix?.lng ?? ""} /><input type="hidden" name="accuracy" value={fix?.accuracy ?? ""} />
      <details>
        <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 600, padding: "6px 0" }}>Owner back at, amount, note (optional)</summary>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          <label style={{ fontSize: 13, color: muted }}>Owner back at<input type="datetime-local" name="owner_back_at" style={field} /></label>
          <label style={{ fontSize: 13, color: muted }}>Amount collected (₹)<input name="amount" inputMode="decimal" placeholder="e.g. 7500" style={field} /></label>
          <label style={{ fontSize: 13, color: muted }}>Note<input name="note" maxLength={2000} placeholder="What they said" style={field} /></label>
        </div>
      </details>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {OUTCOMES.map((o) => (
          <button key={o} name="outcome" value={o} disabled={pending || state === "locating"}
            style={{ ...big, minHeight: 54, gridColumn: o === "not_interested" ? "1 / -1" : undefined, background: o === "paid_advance" ? "#059669" : o === "not_interested" ? "#fff" : "#F6F3EA", color: o === "paid_advance" ? "#fff" : ink, opacity: pending ? 0.6 : 1 }}>
            {OUTCOME_LABEL[o]}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setState("idle")} style={{ ...big, minHeight: 40, fontSize: 13.5, border: 0, background: "transparent", color: muted }}>Cancel</button>
    </form>
  );
}

// ---- Lead list ----

export function LeadRow({ l, slug, km }: { l: FieldLead; slug: string; km?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderTop: `1px solid ${line}` }}>
      <a href={`/c/${slug}/field/leads/${l.id}`} style={{ flex: 1, minWidth: 0, color: ink, textDecoration: "none", minHeight: 44 }}>
        <div style={{ fontWeight: 700, fontSize: 15.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><LeadName l={l} /></div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 3, fontSize: 13, color: muted }}>
          <StatusChip s={l.field_status} />{l.area && <span>{l.area}</span>}{km !== undefined && <b style={{ color: ink }}>{formatKm(km)}</b>}
          {l.next_follow_up_on && <span>Follow up {l.next_follow_up_on.slice(8, 10)}/{l.next_follow_up_on.slice(5, 7)}</span>}
        </div>
      </a>
      <a href={navigateUrl(l)} target="_blank" rel="noopener noreferrer" aria-label={`Navigate to ${name(l)}`} style={{ ...big, minWidth: 48, padding: "0 12px" }}>Go</a>
    </div>
  );
}

/** Big lists stay quick on a phone: at most `max` rows are drawn; filters and search reach the rest. */
/** Lead list. Big lists stay quick on a phone: at most `max` rows are drawn; filters and search reach the rest. */
export function LeadList({ leads, slug, empty, max = 300 }: { leads: FieldLead[]; slug: string; empty?: ReactNode; max?: number }) {
  return (
    <div>
      {leads.length === 0 ? empty : leads.slice(0, max).map((l) => <LeadRow key={l.id} l={l} slug={slug} />)}
      {leads.length > max && <div style={{ fontSize: 13, color: muted, padding: "12px 0" }}>Showing {max} of {leads.length}. Pick an area, segment or search to see the others.</div>}
    </div>
  );
}

// ---- Address with Google Places autocomplete ----

/** Address, area and the map pin. With a Maps key, a Google search box fills them; without one, type the address and tap "Use my location" at the shop. */
export function AddressField({ address, area, lat, lng, placeId, readLink }: { address: string; area: string; lat: number | null; lng: number | null; placeId: string;
  readLink?: (url: string) => Promise<{ name: string | null; lat: number | null; lng: number | null; query: string | null } | { error: string }> }) {
  const [link, setLink] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [addr, setAddr] = useState(address);
  const [ar, setAr] = useState(area);
  const [pt, setPt] = useState<Point | null>(lat !== null && lng !== null ? { lat, lng } : null);
  const [pid, setPid] = useState(placeId);
  const [src, setSrc] = useState<"keep" | "google" | "own">("keep");
  useEffect(() => {
    const fill = (e: Event) => {
      const d = (e as CustomEvent<LivePlace>).detail;
      if (d.address) setAddr(d.address);
      if (d.lat !== null && d.lng !== null) { setPt({ lat: d.lat, lng: d.lng }); setSrc("google"); }
    };
    window.addEventListener("dp-fill-from-google", fill);
    return () => window.removeEventListener("dp-fill-from-google", fill);
  }, []);
  const [msg, setMsg] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasMapsKey() || !box.current) return;
    let el: HTMLElement | null = null;
    loadMaps().then(async (google: GoogleNS) => {
      const places = google.maps.places ?? (await google.maps.importLibrary("places"));
      if (!places?.PlaceAutocompleteElement || !box.current) throw new Error("Places is not enabled for this key");
      el = new places.PlaceAutocompleteElement({ includedRegionCodes: ["in"], locationBias: { center: BENGALURU, radius: 40000 } });
      el!.setAttribute("placeholder", "Search the business on Google Maps");
      el!.style.width = "100%";
      box.current.appendChild(el!);
      const pick = async (place: GoogleNS) => {
        await place.fetchFields({ fields: ["formattedAddress", "location", "id", "addressComponents", "displayName"] });
        setAddr(place.formattedAddress ?? "");
        setPt({ lat: place.location.lat(), lng: place.location.lng() });
        setPid(place.id ?? "");
        setSrc("google");
        const comp = (place.addressComponents ?? []) as { types: string[]; longText: string }[];
        const sub = comp.find((c) => c.types.includes("sublocality_level_1")) ?? comp.find((c) => c.types.includes("sublocality")) ?? comp.find((c) => c.types.includes("neighborhood"));
        if (sub) setAr(sub.longText);
        const company = document.querySelector<HTMLInputElement>("input[name=company_name]");
        if (company && !company.value && place.displayName) company.value = place.displayName;
      };
      el!.addEventListener("gmp-select", (e: Event) => { void pick((e as unknown as { placePrediction: GoogleNS }).placePrediction.toPlace()); });
      el!.addEventListener("gmp-placeselect", (e: Event) => { void pick((e as unknown as { place: GoogleNS }).place); });
    }).catch(() => setMsg("Google search is not available right now. Type the address, and tap Use my location at the shop."));
    return () => { el?.remove(); };
  }, []);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {readLink && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a Google Maps link" aria-label="Google Maps link" inputMode="url" style={field} />
          <button type="button" disabled={!link.trim() || linkBusy} style={{ ...big, minHeight: 46 }} onClick={() => {
            setLinkBusy(true); setMsg("");
            readLink(link).then((r) => {
              if ("error" in r) { setMsg(r.error); return; }
              if (r.lat !== null && r.lng !== null) { setPt({ lat: r.lat, lng: r.lng }); setPid(""); setSrc("own"); }
              if (r.query && /,/.test(r.query) && !addr) setAddr(r.query);
              const company = document.querySelector<HTMLInputElement>("input[name=company_name]");
              if (company && !company.value && r.name) company.value = r.name;
              setMsg(r.lat !== null ? `Filled from the link${r.name ? `: ${r.name}` : ""}.` : "Name filled. The link had no pin: tap Use my location at the shop.");
              setLink("");
            }).catch(() => setMsg("Could not read that link.")).finally(() => setLinkBusy(false));
          }}>{linkBusy ? "Reading…" : "Fill"}</button>
        </div>
      )}
      {hasMapsKey() && <div ref={box} aria-label="Search Google Maps" />}
      {msg && <div style={{ fontSize: 13, color: muted }}>{msg}</div>}
      <label style={{ fontSize: 13, color: muted }}>Address<textarea name="address" rows={2} maxLength={500} value={addr} onChange={(e) => setAddr(e.target.value)} style={{ ...field, minHeight: 64 }} /></label>
      <label style={{ fontSize: 13, color: muted }}>Area / locality<input name="area" maxLength={120} value={ar} onChange={(e) => setAr(e.target.value)} placeholder="e.g. HSR Layout" style={field} /></label>
      <input type="hidden" name="lat" value={pt?.lat ?? ""} /><input type="hidden" name="lng" value={pt?.lng ?? ""} /><input type="hidden" name="place_id" value={pid} /><input type="hidden" name="coords_source" value={src} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 13.5 }}>
        <button type="button" onClick={() => { setMsg(""); getPosition().then((f) => { setPt({ lat: f.lat, lng: f.lng }); setSrc("own"); }).catch((e: Error) => setMsg(e.message)); }} style={{ ...big, minHeight: 44 }}>Use my location</button>
        {pt ? <span>Pin set: {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)} · <button type="button" onClick={() => { setPt(null); setSrc("own"); }} style={{ border: 0, background: "none", color: "#B42318", cursor: "pointer", padding: 0, fontSize: 13.5 }}>Remove</button></span> : <span style={{ color: muted }}>No pin yet</span>}
      </div>
    </div>
  );
}

// ---- Confirm a place found on Google ----

/** Shows the place's details live from Google. "Use these details" fills the form; saving it is the person confirming them. */
export function ConfirmFromGoogle({ placeId, pending }: { placeId: string; pending: boolean }) {
  const [p, setP] = useState<LivePlace | null>(null);
  const [state, setState] = useState(hasMapsKey() ? "loading" : "nokey");
  useEffect(() => { void livePlace(placeId).then((x) => { setP(x); setState(x ? "ready" : "failed"); }); }, [placeId]);
  const use = () => {
    if (!p) return;
    const set = (n: string, v: string | null) => { const el = document.querySelector<HTMLInputElement>(`input[name=${n}]`); if (el && v) el.value = v; };
    set("company_name", p.name);
    set("phone", p.phone);
    window.dispatchEvent(new CustomEvent<LivePlace>("dp-fill-from-google", { detail: p }));
    document.querySelector("input[name=company_name]")?.scrollIntoView({ behavior: "smooth", block: "center" });
    setState("filled");
  };
  return (
    <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
      {pending && <div style={{ color: "#B06000", fontWeight: 600 }}>Added from Google Maps. Check the details at the shop and save them as yours.</div>}
      {state === "nokey" && <div style={{ color: muted }}>Live Google details need the Maps key. Type the details yourself and save.</div>}
      {state === "loading" && <div style={{ color: muted }}>Loading the details from Google…</div>}
      {state === "failed" && <div style={{ color: muted }}>Google did not return details for this place. Type them yourself and save.</div>}
      {p && (
        <>
          <div><b>{p.name}</b>{p.phone && <div>{p.phone}</div>}{p.address && <div style={{ color: muted }}>{p.address}</div>}</div>
          <button type="button" onClick={use} style={{ ...bigPrimary, width: "100%" }}>{state === "filled" ? "Filled below: check and tap Save changes" : "Use these details"}</button>
          <div style={{ fontSize: 12.5, color: muted }}>Shown live from Google and not stored until you save the form.</div>
        </>
      )}
    </div>
  );
}
