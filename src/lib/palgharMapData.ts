/** Shared map landmark types and Aranya Residences site coordinates (SSR-safe). */

export interface MapLandmark {
  id: string;
  name: string;
  category: "Essentials" | "Transit" | "Coast";
  time: string;
  distance: string;
  summary: string;
  lat: number;
  lng: number;
  ring: string;
}

export const ARANYA_COORDS: [number, number] = [19.6967, 72.7654];

