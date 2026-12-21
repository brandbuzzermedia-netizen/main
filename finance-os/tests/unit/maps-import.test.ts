import { describe, expect, it } from "vitest";
import { normHeader, planMapsImport } from "@/lib/maps-import";

describe("Google Maps CSV import", () => {
  it("reads an Apify-style export (title, totalScore, location/lat ...)", () => {
    const csv = [
      "title,totalScore,reviewsCount,street,city,phone,categoryName,website,url,placeId,location/lat,location/lng",
      'Shine Car Detailing,4.7,312,"27th Main, HSR Layout",Bengaluru,098450 12345,Car detailing service,https://shine.example,https://www.google.com/maps/place/?q=place_id:ChIJa,ChIJa,12.9116,77.6474',
      "City Garage,4.1,45,BTM Layout,Bengaluru,+91 99887 76655,Auto repair shop,,,ChIJb,12.9166,77.6101",
      "Shine Car Detailing,4.7,312,HSR,Bengaluru,098450 12345,Car detailing service,,,ChIJa,12.9116,77.6474",
    ].join("\n");
    const p = planMapsImport(csv);
    expect(p.total).toBe(3);
    expect(p.duplicatesInFile).toBe(1);
    expect(p.rows).toHaveLength(2);
    expect(p.rows[0]).toMatchObject({ company_name: "Shine Car Detailing", phone_e164: "+919845012345", address: "27th Main, HSR Layout, Bengaluru", area: "Bengaluru",
      lat: 12.9116, lng: 77.6474, place_id: "ChIJa", field_segment: "car_detailing" });
    expect(p.rows[0].notes).toBe("Category: Car detailing service\nGoogle rating 4.7 (312 reviews)\nWebsite: https://shine.example\nGoogle Maps: https://www.google.com/maps/place/?q=place_id:ChIJa");
    expect(p.rows[1]).toMatchObject({ company_name: "City Garage", phone_e164: "+919988776655", field_segment: "garage" });
  });
  it("reads an Outscraper-style export (name, full_address, site, latitude ...)", () => {
    const csv = "name,full_address,phone,site,type,rating,reviews,latitude,longitude,place_id\nAnil Motors,\"80 Feet Rd, Koramangala, Bengaluru\",9876543210,http://anil.example,Used car dealer,4.3,\"1,204\",12.9352,77.6245,ChIJc\n";
    const p = planMapsImport(csv);
    expect(p.rows[0]).toMatchObject({ company_name: "Anil Motors", address: "80 Feet Rd, Koramangala, Bengaluru", phone_e164: "+919876543210", lat: 12.9352, field_segment: "used_car_dealer", place_id: "ChIJc" });
    expect(p.rows[0].notes).toContain("Google rating 4.3 (1204 reviews)");
  });
  it("accepts rows pasted from a spreadsheet, keeps shops without a phone if they have an address or pin, drops the rest", () => {
    const p = planMapsImport("Name\tAddress\tPhone\nNo Phone Studio\tJayanagar, Bengaluru\t\nNothing Known\t\t\n\tSomewhere\t9876543210\n");
    expect(p.rows.map((r) => r.company_name)).toEqual(["No Phone Studio"]);
    expect(p.invalid).toBe(2);
  });
  it("ignores fake pins and unsafe links", () => {
    const p = planMapsImport("title,latitude,longitude,website,phone\nX,0,0,javascript:alert(1),9876543210\n");
    expect(p.rows[0]).toMatchObject({ lat: null, lng: null, notes: null });
  });
  it("normalises header names from different tools", () => {
    expect(normHeader("phoneUnformatted")).toBe("phone unformatted");
    expect(normHeader("location/lat")).toBe("location lat");
    expect(normHeader(" Place_ID ")).toBe("place id");
  });
});
