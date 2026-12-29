/**
 * Commercial Property Configuration
 * Centralizes developer branding, architectural massing, interior design packages,
 * amenities, and booking endpoints so the spatial engine can be reused across clients.
 */

export interface InteriorPackageSpec {
  id: "oak-sage" | "marble-charcoal" | "coastal-travertine";
  name: string;
  tagline: string;
  flooring: string;
  millwork: string;
  upholstery: string;
  swatchHex: string;
}

export interface PropertySpec {
  developer: string;
  brandTagline: string;
  name: string;
  location: string;
  regionDisclaimer: string;
  tower: string;
  floors: number;
  unitsPerFloor: number;
  podiumHeightM: number;
  floorHeightM: number;
  defaultSolarPreset: "morning" | "noon" | "golden" | "dusk";
  contactEmail: string;
  bookingEndpoint: string;
  interiorPackages: readonly InteriorPackageSpec[];
}

export const COMMERCIAL_PROPERTY: PropertySpec = {
  developer: "Aranya Development Group",
  brandTagline: "Spatial 3D",
  name: "Aranya Residences",
  location: "Palghar, Maharashtra",
  regionDisclaimer: "Concept architectural demonstration inspired by Palghar, Maharashtra. Simulated pricing, availability, and surroundings are illustrative.",
  tower: "Tower A",
  floors: 12,
  unitsPerFloor: 4,
  podiumHeightM: 4.2,
  floorHeightM: 3.14,
  defaultSolarPreset: "golden",
  contactEmail: "concierge@aranya-spatial.demo",
  bookingEndpoint: "/api/inquiries",
  interiorPackages: [
    {
      id: "oak-sage",
      name: "Warm Contemporary",
      tagline: "European oak planks, lime-washed plaster & bouclé",
      flooring: "Natural European Oak",
      millwork: "Kiln-Cured Burma Teak",
      upholstery: "Oat & Sage Bouclé",
      swatchHex: "#c69e70",
    },
    {
      id: "marble-charcoal",
      name: "Modern Luxury",
      tagline: "Statuario marble, smoked walnut & dark titanium",
      flooring: "Honed Statuario Marble",
      millwork: "Smoked Espresso Walnut",
      upholstery: "Charcoal Wool & Leather",
      swatchHex: "#36383e",
    },
    {
      id: "coastal-travertine",
      name: "Natural Minimalist",
      tagline: "Matte limestone travertine, pale ash & coastal linen",
      flooring: "Honed Travertine Tile",
      millwork: "Bleached Ash Timber",
      upholstery: "Raw Belgian Linen",
      swatchHex: "#dfd3bf",
    },
  ],
};
