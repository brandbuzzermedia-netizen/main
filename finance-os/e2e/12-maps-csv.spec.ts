import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { expectHealthy, OWNER_STATE, skipLoader } from "./helpers";

test.use({ storageState: OWNER_STATE });
test.beforeEach(async ({ page }) => skipLoader(page));

test("Google Maps CSV: upload from the Leads tab, leads land on the contacts list and the field map; a repeat upload adds nothing", async ({ page }) => {
  const run = Date.now() % 100000;
  const p5 = String(run).padStart(5, "0");
  const csv = [
    "title,totalScore,reviewsCount,street,city,phone,categoryName,website,placeId,location/lat,location/lng",
    `Gloss Detailing ${run},4.7,312,"27th Main, HSR Layout",Bengaluru,98450${p5},Car detailing service,https://gloss.example,ChIJx${run},12.9116,77.6474`,
    `Wheel Garage ${run},4.1,45,BTM Layout,Bengaluru,99887${p5},Auto repair shop,,ChIJy${run},12.9166,77.6101`,
  ].join("\n");
  const upload = async () => {
    await page.goto("/c/demo-gbs/leads");
    await page.getByRole("link", { name: "Google Maps CSV" }).click();
    await expectHealthy(page);
    await page.setInputFiles("input[name=file]", { name: "maps.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByRole("button", { name: "Import leads" }).click();
  };
  await upload();
  await expect(page).toHaveURL(/\/c\/demo-gbs\/leads\?source=Google/);
  await expect(page.getByRole("status")).toContainText("Added 2 lead(s) from Google Maps, also on the field visit list and map.");
  await expect(page.getByText(`Gloss Detailing ${run}`).first()).toBeVisible();

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await db.from("contacts").select("company_name, phone_e164, lat, place_id, field_status, field_segment, source, notes").eq("place_id", `ChIJx${run}`).single();
  expect(data).toMatchObject({ company_name: `Gloss Detailing ${run}`, phone_e164: `+9198450${p5}`, lat: 12.9116, field_status: "to_visit", field_segment: "car_detailing", source: "Google Maps" });
  expect(data!.notes).toContain("Google rating 4.7 (312 reviews)");

  // On the field list (and map), with directions.
  await page.goto(`/c/demo-gbs/field/leads?q=${run}`);
  await expect(page.getByRole("link", { name: `Navigate to Gloss Detailing ${run}` })).toHaveAttribute("href", /destination=12\.9116%2C77\.6474/);

  // The same file again adds nothing.
  await upload();
  await expect(page.getByRole("status")).toContainText("Added 0 lead(s)");
  await expect(page.getByRole("status")).toContainText("2 already in the OS were skipped.");
});
