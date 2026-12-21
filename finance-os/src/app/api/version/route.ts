import { NextResponse } from "next/server";

/** Which build is live, so an open app (or the installed iPhone app) can tell that a newer version was deployed. */
export const dynamic = "force-dynamic";
export function GET() {
  const version = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
  return NextResponse.json({ version }, { headers: { "cache-control": "no-store" } });
}
