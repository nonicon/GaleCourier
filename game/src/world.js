// The Ember Coast: an analytic archipelago. Terrain height is a pure function
// of (x, z) so physics, rendering and the minimap always agree, and the whole
// world needs no asset files. Units are metres; x is east, z is north, y is up.

export const WORLD_RADIUS = 5200; // soft boundary; the courier turns back here
export const SEA_LEVEL = 0;

// The home strip: a paved runway on the coast, aligned north (along +z).
export const RUNWAY = { x: 0, z: 0, length: 900, width: 46, heading: 0, elevation: 6 };
// A short grass strip on the far island, used by the landing mission's alternate.
export const FAR_STRIP = { x: -2350, z: 2650, length: 560, width: 34, heading: 0.6, elevation: 14 };

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Deterministic value noise from layered sines: cheap, smooth, seedless.
function swell(x, z) {
  return (
    Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 - 0.6) * 0.55 +
    Math.sin(x * 0.00071 - z * 0.00093 + 4.1) * 0.45 +
    Math.sin((x + z) * 0.0031) * 0.16 +
    Math.cos(x * 0.0052) * Math.sin(z * 0.0044) * 0.09
  );
}

// Island masks: each island is a raised dome with its own character.
const ISLANDS = [
  { x: 0, z: 300, r: 2100, peak: 150 },        // home island, gentle
  { x: -2400, z: 2700, r: 1500, peak: 260 },   // far island, far strip
  { x: 2600, z: 1900, r: 1700, peak: 580 },    // the Ember peaks
  { x: 1900, z: -2100, r: 1500, peak: 300 },   // south-east highland
  { x: -2700, z: -1600, r: 1600, peak: 210 },  // south-west hills
  { x: 300, z: 3900, r: 1300, peak: 340 },     // north isle
];

// The canyon: a carved valley through the Ember peaks for the slalom mission.
// Returns how strongly a point sits inside the canyon channel (0..1).
export function canyonFactor(x, z) {
  // Channel centreline snakes east of the peaks, running south to north.
  const centre = 2350 + Math.sin(z * 0.0011) * 420;
  const d = Math.abs(x - centre);
  const along = smoothstep(-400, 500, z) * (1 - smoothstep(2900, 3700, z));
  return (1 - smoothstep(90, 430, d)) * along;
}

function stripFlatten(x, z, strip) {
  // Distance in strip-local coordinates (along, across).
  const dx = x - strip.x, dz = z - strip.z;
  const s = Math.sin(strip.heading), c = Math.cos(strip.heading);
  const along = dx * s + dz * c;
  const across = dx * c - dz * s;
  const inAlong = 1 - smoothstep(strip.length / 2, strip.length / 2 + 260, Math.abs(along));
  const inAcross = 1 - smoothstep(strip.width * 1.6, strip.width * 1.6 + 240, Math.abs(across));
  return inAlong * inAcross;
}

export function terrainHeight(x, z) {
  let h = -26; // open sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d < 1.25) {
      const dome = Math.max(0, 1 - d * d);
      const rugged = 0.88 + swell(x, z) * 0.34;
      h = Math.max(h, -18 + dome * isl.peak * rugged);
    }
  }
  // Carve the canyon floor down toward the sea.
  const cf = canyonFactor(x, z);
  if (cf > 0) h = h * (1 - cf * 0.9) + 20 * cf;
  // Flatten both strips so landings have somewhere honest to happen.
  const f1 = stripFlatten(x, z, RUNWAY);
  if (f1 > 0) h = h * (1 - f1) + RUNWAY.elevation * f1;
  const f2 = stripFlatten(x, z, FAR_STRIP);
  if (f2 > 0) h = h * (1 - f2) + FAR_STRIP.elevation * f2;
  return h;
}

export function isWater(x, z) {
  return terrainHeight(x, z) < SEA_LEVEL + 0.5;
}

// Surface kind at a point, for colouring and for landing judgement.
export function surfaceAt(x, z) {
  for (const strip of [RUNWAY, FAR_STRIP]) {
    const dx = x - strip.x, dz = z - strip.z;
    const s = Math.sin(strip.heading), c = Math.cos(strip.heading);
    const along = dx * s + dz * c;
    const across = dx * c - dz * s;
    if (Math.abs(along) <= strip.length / 2 && Math.abs(across) <= strip.width / 2) {
      return strip === RUNWAY ? "runway" : "grass-strip";
    }
  }
  const h = terrainHeight(x, z);
  if (h < SEA_LEVEL + 0.5) return "water";
  if (h < 4) return "beach";
  return "land";
}

// Landmarks the renderer draws and the minimap plots. Positions are fixed so
// every sortie flies the same coast.
export const LANDMARKS = [
  { kind: "lighthouse", x: 780, z: -520, name: "Ember Light" },
  { kind: "hangar", x: -130, z: -260, name: "Courier hangar" },
  { kind: "hangar", x: -130, z: -120, name: "Fuel shed" },
  { kind: "tower", x: 120, z: 60, name: "Home tower" },
  { kind: "turbine", x: -900, z: 900, name: "West turbine" },
  { kind: "turbine", x: -1150, z: 1250, name: "West turbine" },
  { kind: "turbine", x: 1500, z: -900, name: "South turbine" },
  { kind: "village", x: 620, z: 700, name: "Port Sable" },
  { kind: "village", x: -2050, z: 2350, name: "Farhaven" },
  { kind: "boat", x: 950, z: -1050, name: "Mail boat" },
  { kind: "boat", x: -1500, z: 300, name: "Ferry" },
  { kind: "boat", x: 300, z: 3000, name: "Trawler" },
];

// Trees are scattered by a hashed grid: same forest every flight, no storage.
export function treesNear(cx, cz, radius) {
  const out = [];
  const step = 95;
  const x0 = Math.floor((cx - radius) / step), x1 = Math.ceil((cx + radius) / step);
  const z0 = Math.floor((cz - radius) / step), z1 = Math.ceil((cz + radius) / step);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      let seed = (ix * 374761393 + iz * 668265263) | 0;
      seed = (seed ^ (seed >> 13)) | 0;
      const r1 = ((seed * 1274126177) >>> 0) / 4294967295;
      if (r1 > 0.42) continue;
      const x = ix * step + r1 * 60 - 30;
      const z = iz * step + ((seed >> 8) & 63) - 32;
      const h = terrainHeight(x, z);
      if (h < 5 || h > 190) continue;
      if (surfaceAt(x, z) === "runway") continue;
      out.push({ x, z, y: h, size: 9 + r1 * 10, hue: r1 });
    }
  }
  return out;
}

// Clouds drift slowly east; positions wrap inside the world.
export const CLOUDS = Array.from({ length: 46 }, (_, i) => {
  const a = i * 2.399963; // golden angle spread
  const r = 500 + (i * 173) % 4200;
  return {
    x: Math.cos(a) * r,
    z: Math.sin(a) * r + 600,
    y: 430 + ((i * 97) % 260),
    size: 130 + ((i * 61) % 190),
    puffs: 4 + (i % 4),
    seed: i * 1.618,
  };
});
