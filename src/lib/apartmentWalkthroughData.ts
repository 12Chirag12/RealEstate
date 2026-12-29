/**
 * Canonical 2 BHK corner suite floorplan geometry, room zones, waypoints,
 * and 2D AABB collision data for Aranya Residences Tower A.
 *
 * Canonical coordinates (lx, lz) assume Unit 1 (sx = -1, sz = +1) magnitudes:
 * - lx in [1.54, 12.0] (1.54 = central lift lobby wall, 12.0 = outer corner facade)
 * - lz in [0.08, 10.06] (0.08 = party wall, 8.46 = living/bedroom glass line, 10.06 = sky deck rail)
 * World transform for unit (1..4): wx = lx * sx, wz = lz * sz.
 */

export type ExplorerMode = 0 | 1 | 2 | 3; // 0: Full Block, 1: Floor Slice, 2: Suite Orbit, 3: First-Person Walkthrough

export interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomZone {
  id: string;
  name: string;
  shortName: string;
  areaSqFt: number;
  dimensions: string;
  description: string;
  bounds: Box2D;
  /** Canonical spawn point inside this room */
  waypoint: {
    lx: number;
    lz: number;
    /** Canonical facing direction vector (lookX, lookZ) */
    lookLx: number;
    lookLz: number;
    pitch?: number;
  };
}

export const SUITE_ROOMS: readonly RoomZone[] = [
  {
    id: "foyer",
    name: "Entry Foyer & Gallery",
    shortName: "Foyer",
    areaSqFt: 74,
    dimensions: "11'0\" × 6'8\"",
    description: "Private lift-lobby entry leading straight into the corner gallery.",
    bounds: { minX: 5.05, maxX: 8.0, minZ: 2.75, maxZ: 4.25 },
    waypoint: { lx: 6.35, lz: 3.45, lookLx: 0.0, lookLz: 1.0 },
  },
  {
    id: "living",
    name: "Living & Dining Lounge",
    shortName: "Living",
    areaSqFt: 256,
    dimensions: "19'6\" × 13'2\"",
    description: "Dual-aspect corner lounge opening onto the wrap-around sky deck.",
    bounds: { minX: 1.65, maxX: 8.0, minZ: 4.35, maxZ: 8.42 },
    waypoint: { lx: 6.25, lz: 6.45, lookLx: -0.96, lookLz: 0.22 },
  },
  {
    id: "kitchen",
    name: "Modular Kitchen & Dining",
    shortName: "Kitchen",
    areaSqFt: 89,
    dimensions: "11'2\" × 8'0\"",
    description: "Stone counter peninsula with dining nook & northern daylight.",
    bounds: { minX: 1.65, maxX: 5.0, minZ: 0.2, maxZ: 4.25 },
    waypoint: { lx: 2.10, lz: 3.63, lookLx: 0.42, lookLz: -1.0, pitch: -0.17 },
  },
  {
    id: "primary",
    name: "Primary Corner Suite",
    shortName: "Primary",
    areaSqFt: 163,
    dimensions: "14'2\" × 11'6\"",
    description: "Burma teak headboard wall, corner Low-E glass & sky-deck outlook.",
    bounds: { minX: 8.12, maxX: 11.9, minZ: 4.35, maxZ: 8.42 },
    waypoint: { lx: 9.05, lz: 6.45, lookLx: 1.0, lookLz: 0.1, pitch: -0.14 },
  },
  {
    id: "guest",
    name: "Second Bedroom",
    shortName: "Bedroom 2",
    areaSqFt: 130,
    dimensions: "12'4\" × 10'6\"",
    description: "Cross-ventilated second bedroom overlooking the green horizon.",
    bounds: { minX: 8.12, maxX: 11.9, minZ: 0.2, maxZ: 4.25 },
    waypoint: { lx: 9.1, lz: 2.15, lookLx: 1.0, lookLz: -0.07, pitch: -0.14 },
  },
  {
    id: "bathroom",
    name: "Guest Bathroom",
    shortName: "Bath",
    areaSqFt: 74,
    dimensions: "9'7\" × 8'0\"",
    description: "Stone vanity, frameless shower screen and porcelain fittings.",
    bounds: { minX: 5.05, maxX: 8.0, minZ: 0.24, maxZ: 2.73 },
    waypoint: { lx: 6.52, lz: 2.21, lookLx: -0.20, lookLz: -1, pitch: -0.27 },
  },
  {
    id: "balcony",
    name: "Wrap-Around Sky Balcony",
    shortName: "Balcony",
    areaSqFt: 94,
    dimensions: "31'0\" × 5'0\"",
    description: "Full-width cantilevered glass deck overlooking Tower A & podium.",
    bounds: { minX: 1.65, maxX: 11.9, minZ: 8.48, maxZ: 10.0 },
    waypoint: { lx: 5.75, lz: 9.1, lookLx: 0.27, lookLz: 1.0, pitch: -0.14 },
  },
];

/**
 * Interior/perimeter wall & large furniture colliders in canonical (lx, lz) space.
 * Intentional doorway gaps allow smooth game walking between every room:
 * - Living <-> Kitchen/Gallery: lx [2.35 .. 4.15] and [5.45 .. 7.45] at lz = 4.29
 * - Living <-> Primary Suite: lz [4.65 .. 6.00] at lx = 8.06
 * - Gallery <-> Guest Suite: lz [2.60 .. 3.95] at lx = 8.06
 * - Living <-> Sky Balcony: lx [4.55 .. 6.95] at lz = 8.46
 */
export const SUITE_COLLIDERS: readonly Box2D[] = [
  // Perimeter walls
  { minX: 1.45, maxX: 1.72, minZ: 0.0, maxZ: 10.12 }, // Corridor wall
  { minX: 1.45, maxX: 12.1, minZ: 0.0, maxZ: 0.24 }, // North party wall
  { minX: 11.86, maxX: 12.12, minZ: 0.0, maxZ: 10.12 }, // Outer corner wall
  { minX: 1.55, maxX: 12.05, minZ: 9.94, maxZ: 10.18 }, // Balcony glass balustrade

  // Balcony sliding glass wall with wide open slider at lx [4.55 .. 6.95]
  { minX: 1.6, maxX: 4.55, minZ: 8.36, maxZ: 8.58 },
  { minX: 6.95, maxX: 12.0, minZ: 8.36, maxZ: 8.58 },

  // Interior horizontal wall lz = 4.29 with wide arch doorways
  { minX: 1.6, maxX: 2.35, minZ: 4.19, maxZ: 4.4 },
  { minX: 4.15, maxX: 5.45, minZ: 4.19, maxZ: 4.4 },
  { minX: 7.45, maxX: 11.95, minZ: 4.19, maxZ: 4.4 },

  // Vertical partition lx = 8.06 with doorways to Guest (2.60..3.95) & Primary (4.65..6.00)
  { minX: 7.96, maxX: 8.17, minZ: 0.15, maxZ: 2.6 },
  { minX: 7.96, maxX: 8.17, minZ: 3.95, maxZ: 4.65 },
  { minX: 7.96, maxX: 8.17, minZ: 6.0, maxZ: 8.48 },

  // Kitchen partition wall lx = 5.04 (open bottom doorway lz 2.9..4.2)
  { minX: 4.94, maxX: 5.14, minZ: 0.15, maxZ: 2.9 },

  // Key furniture AABBs (so player walks around sofa, dining table, beds, kitchen counter)
  { minX: 1.68, maxX: 4.92, minZ: 0.18, maxZ: 0.92 }, // Kitchen rear counter
  { minX: 4.22, maxX: 4.94, minZ: 0.85, maxZ: 2.65 }, // Kitchen side counter
  { minX: 2.68, maxX: 4.12, minZ: 2.38, maxZ: 3.28 }, // Dining table
  { minX: 5.31, maxX: 7.79, minZ: 0.22, maxZ: 1.20 }, // Vanity
  { minX: 5.25, maxX: 5.88, minZ: 1.57, maxZ: 2.23 }, // WC
  { minX: 7.10, maxX: 7.18, minZ: 0.95, maxZ: 1.87 }, // Shower screen
  { minX: 2.5, maxX: 3.62, minZ: 4.95, maxZ: 7.98 }, // Living sofa + lounge
  { minX: 3.98, maxX: 5.22, minZ: 5.75, maxZ: 7.22 }, // Coffee table
  { minX: 7.24, maxX: 7.98, minZ: 5.42, maxZ: 7.92 }, // TV console
  { minX: 9.44, maxX: 11.86, minZ: 5.48, maxZ: 7.52 }, // Primary bed
  { minX: 9.44, maxX: 11.86, minZ: 1.12, maxZ: 3.12 }, // Guest bed
];

export function unitSigns(unit: number): { sx: number; sz: number } {
  const sx = unit === 1 || unit === 4 ? -1 : 1;
  const sz = unit <= 2 ? 1 : -1;
  return { sx, sz };
}

export function canonicalToWorld(
  lx: number,
  lz: number,
  unit: number
): [number, number] {
  const { sx, sz } = unitSigns(unit);
  return [lx * sx, lz * sz];
}

export function worldToCanonical(
  wx: number,
  wz: number,
  unit: number
): [number, number] {
  const { sx, sz } = unitSigns(unit);
  return [wx * sx, wz * sz];
}

export function detectRoomAtCanonical(lx: number, lz: number): RoomZone {
  for (const room of SUITE_ROOMS) {
    const b = room.bounds;
    if (lx >= b.minX && lx <= b.maxX && lz >= b.minZ && lz <= b.maxZ) {
      return room;
    }
  }
  return SUITE_ROOMS[1]; // fallback to living
}

/**
 * Resolves circle-vs-AABB collisions in canonical suite space so the player
 * slides smoothly along walls and through open doorways.
 */
export function resolveSuiteCollision(
  nextLx: number,
  nextLz: number,
  radius = 0.28,
  unit = 1
): [number, number] {
  let x = Math.max(1.82, Math.min(11.75, nextLx));
  let z = Math.max(0.34, Math.min(9.84, nextLz));

  const colliders = collisionBoxes(unit);
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          // Fallback push out to nearest edge if center somehow enters AABB
          const leftPen = Math.abs(x - c.minX);
          const rightPen = Math.abs(c.maxX - x);
          const topPen = Math.abs(z - c.minZ);
          const bottomPen = Math.abs(c.maxZ - z);
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) x = c.minX - radius;
          else if (minPen === rightPen) x = c.maxX + radius;
          else if (minPen === topPen) z = c.minZ - radius;
          else z = c.maxZ + radius;
        }
      }
    }
  }

  return [x, z];
}


type PlanPoint = readonly [number, number];

/** The two plans use an opening on opposite sides of the guest bath partition. */
export function bathroomWallSegments(unit: number): readonly [number, number][] {
  return unit % 2 === 0 ? [[5.05, 5.72], [6.72, 8.0]] : [[5.05, 6.27], [7.28, 8.0]];
}

function collisionBoxes(unit: number): readonly Box2D[] {
  return [...SUITE_COLLIDERS, ...bathroomWallSegments(unit).map(([minX, maxX]) => ({
    minX, maxX, minZ: 2.58, maxZ: 2.75,
  }))];
}

export function routeThroughSuite(from: PlanPoint, to: PlanPoint, unit: number): PlanPoint[] {
  const radius = 0.27;
  const colliders = collisionBoxes(unit);
  const clear = (x: number, z: number) =>
    x >= 1.82 && x <= 11.75 && z >= 0.34 && z <= 9.84 &&
    colliders.every((box) => {
      const dx = Math.max(box.minX - x, x - box.maxX, 0);
      const dz = Math.max(box.minZ - z, z - box.maxZ, 0);
      return dx * dx + dz * dz >= radius * radius;
    });

  const hasLine = (a: PlanPoint, b: PlanPoint) => {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
    for (let i = 1; i <= steps; i++) {
      const ratio = i / steps;
      if (!clear(a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio)) return false;
    }
    return true;
  };

  if (hasLine(from, to)) return [from, to];

  // Search the walkable area, then remove every corner that can be reached directly.
  const cell = 0.16;
  const width = 63;
  const height = 60;
  const point = (index: number): PlanPoint => [1.82 + (index % width) * cell, 0.34 + Math.floor(index / width) * cell];
  const nearest = (position: PlanPoint) => {
    let best = -1;
    let distance = 0.52;
    for (let index = 0; index < width * height; index++) {
      const candidate = point(index);
      const d = Math.hypot(position[0] - candidate[0], position[1] - candidate[1]);
      if (d < distance && clear(...candidate) && hasLine(position, candidate)) {
        best = index;
        distance = d;
      }
    }
    return best;
  };

  const start = nearest(from);
  const goal = nearest(to);
  if (start < 0 || goal < 0) return [];
  const previous = new Int32Array(width * height).fill(-1);
  previous[start] = start;
  const queue = [start];
  for (let i = 0; i < queue.length && previous[goal] < 0; i++) {
    const node = queue[i];
    const column = node % width;
    const row = Math.floor(node / width);
    const adjacent = [
      column > 0 ? node - 1 : -1, column < width - 1 ? node + 1 : -1,
      row > 0 ? node - width : -1, row < height - 1 ? node + width : -1,
    ];
    for (const next of adjacent) {
      if (next < 0 || previous[next] >= 0 || !hasLine(point(node), point(next))) continue;
      previous[next] = node;
      queue.push(next);
    }
  }

  if (previous[goal] < 0) return [];
  const points: PlanPoint[] = [to];
  for (let node = goal; node !== start; node = previous[node]) points.push(point(node));
  points.push(point(start), from);
  points.reverse();
  const smoothed = [from];
  let last = 0;
  while (last < points.length - 1) {
    let next = points.length - 1;
    while (next > last + 1 && !hasLine(points[last], points[next])) next--;
    smoothed.push(points[next]);
    last = next;
  }
  return smoothed;
}
