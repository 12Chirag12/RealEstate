import { NextResponse } from "next/server";
import { RESIDENCES } from "@/data/residences";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const aspect = searchParams.get("aspect");
  const status = searchParams.get("status");

  const filtered = RESIDENCES.filter((unit) => {
    if (aspect && aspect !== "all" && unit.aspect !== aspect) return false;
    if (status && status !== "all" && unit.status !== status) return false;
    return true;
  });

  return NextResponse.json({
    project: "Aranya Residences — Tower A",
    location: "Palghar, Maharashtra",
    totalUnits: RESIDENCES.length,
    count: filtered.length,
    residences: filtered,
  });
}
