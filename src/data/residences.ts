import { COMMERCIAL_PROPERTY } from "@/data/propertyConfig";

export const PROPERTY = {
  name: COMMERCIAL_PROPERTY.name,
  developer: COMMERCIAL_PROPERTY.developer,
  brandTagline: COMMERCIAL_PROPERTY.brandTagline,
  location: COMMERCIAL_PROPERTY.location,
  tower: COMMERCIAL_PROPERTY.tower,
  floors: COMMERCIAL_PROPERTY.floors,
  unitsPerFloor: COMMERCIAL_PROPERTY.unitsPerFloor,
  podiumHeightM: COMMERCIAL_PROPERTY.podiumHeightM,
  floorHeightM: COMMERCIAL_PROPERTY.floorHeightM,
} as const;

export type ResidenceStatus = "Available" | "Limited" | "Reserved" | "Sold";
export type WingAspect = "Southwest" | "Southeast" | "Northeast" | "Northwest";
export type ResidenceTier = "Garden Podium" | "Mid-Rise" | "Sky Deck";
export type SolarPresetKey = "morning" | "noon" | "golden" | "dusk";
export type RenderMode = "arch" | "blueprint";

export interface Residence {
  id: number;
  floor: number;
  unit: number;
  aspect: WingAspect;
  view: string;
  carpetSqFt: number;
  carpetSqM: number;
  superBuiltSqFt: number;
  priceLakhs: number;
  elevationM: number;
  status: ResidenceStatus;
  tier: ResidenceTier;
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  vastuNote: string;
}

export const ASPECTS: readonly WingAspect[] = [
  "Southwest",
  "Southeast",
  "Northeast",
  "Northwest",
];

const VIEWS: Record<number, string> = {
  1: "Southwest Horizon & Gardens",
  2: "20.8m Lap Pool & Arrival Plaza",
  3: "Eastern Hills & Palm Grove",
  4: "Botanical Courtyard & Park",
};

const CARPET_SQFT: Record<number, number> = {
  1: 785,
  2: 795,
  3: 756,
  4: 768,
};

const VASTU_NOTES: Record<number, string> = {
  1: "Afternoon light and sunset balcony exposure",
  2: "Morning sun over the pool deck & dual-aspect lounge",
  3: "Direct sunrise orientation ideal for natural morning light",
  4: "Cool northern daylight & serene canopy outlook",
};

const STATUS_PATTERN: readonly ResidenceStatus[] = [
  "Available",
  "Available",
  "Sold",
  "Available",
  "Reserved",
  "Available",
  "Available",
  "Sold",
  "Available",
  "Reserved",
  "Available",
  "Available",
];

export const RESIDENCES: readonly Residence[] = (() => {
  const list: Residence[] = [];
  for (let floor: number = PROPERTY.floors; floor >= 1; floor--) {
    for (let unit = 1; unit <= PROPERTY.unitsPerFloor; unit++) {
      const id = floor * 100 + unit;
      const idx = (floor * 3 + unit * 5) % STATUS_PATTERN.length;
      const status: ResidenceStatus =
        floor === PROPERTY.floors && unit <= 2 ? "Limited" : STATUS_PATTERN[idx];
      const priceLakhs = +(68 + (floor - 1) * 1.45 + (unit <= 2 ? 2.8 : 0)).toFixed(1);
      const carpetSqFt = CARPET_SQFT[unit];
      const carpetSqM = +(carpetSqFt * 0.0929).toFixed(1);
      const superBuiltSqFt = Math.round(carpetSqFt * 1.38);
      const elevationM = +(PROPERTY.podiumHeightM + (floor - 1) * PROPERTY.floorHeightM).toFixed(1);
      const tier: ResidenceTier =
        floor >= 9 ? "Sky Deck" : floor >= 5 ? "Mid-Rise" : "Garden Podium";

      list.push({
        id,
        floor,
        unit,
        aspect: ASPECTS[unit - 1],
        view: VIEWS[unit],
        carpetSqFt,
        carpetSqM,
        superBuiltSqFt,
        priceLakhs,
        elevationM,
        status,
        tier,
        bedrooms: 2,
        bathrooms: 2,
        balconies: 1,
        vastuNote: VASTU_NOTES[unit],
      });
    }
  }
  return list;
})();

export function getResidenceByFloorUnit(floor: number, unit: number): Residence {
  return (
    RESIDENCES.find((r) => r.floor === floor && r.unit === unit) ?? RESIDENCES[0]
  );
}

export function getResidenceById(id: number): Residence | undefined {
  return RESIDENCES.find((r) => r.id === id);
}

export function formatINR(lakhs: number): string {
  if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)} Cr`;
  return `₹${lakhs.toFixed(1)} L`;
}

export function formatRupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}
