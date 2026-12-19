// Flight model and sortie logic: throttle, lift, stall, fuel, damage, and the
// four courier missions. Deliberately arcade-honest: energy matters, turns
// cost speed, and a heavy arrival bends the airframe instead of ending the run.

import { RUNWAY, FAR_STRIP, WORLD_RADIUS, terrainHeight, surfaceAt } from "./world.js";

export const MISSIONS = [
  {
    id: "rings",
    name: "1 · Ring Run",
    brief: "Thread all 8 sky rings over the home island. Clean centres score more.",
    goal: "rings",
  },
  {
    id: "cargo",
    name: "2 · Cargo Drop",
    brief: "Carry the mail crate to the beacon at Port Sable and drop it with SPACE.",
    goal: "cargo",
  },
  {
    id: "canyon",
    name: "3 · Canyon Slalom",
    brief: "Six low gates through the Ember canyon. Stay fast, stay off the walls.",
    goal: "rings",
  },
  {
    id: "landing",
    name: "4 · Precision Landing",
    brief: "Crosswind final to the home strip. Touch down gently on the numbers.",
    goal: "landing",
  },
  {
    id: "free",
    name: "5 · Free Flight",
    brief: "No contract. The whole Ember Coast, a full tank, and the evening light.",
    goal: "free",
  },
];

function ring(x, y, z, heading, radius = 42) {
  return { x, y, z, heading, radius, passed: false, quality: 0 };
}

// Ring courses are laid out once; each sortie resets their passed flags.
export function buildCourse(missionId) {
  if (missionId === "rings") {
    return [
      ring(0, 210, 1250, 0), ring(650, 260, 1850, 0.7), ring(1350, 330, 1500, 1.7),
      ring(1500, 290, 650, 2.6), ring(900, 240, -150, 3.4), ring(150, 300, -850, 4.2),
      ring(-750, 350, -650, 5.0), ring(-650, 260, 450, 5.9),
    ];
  }
  if (missionId === "canyon") {
    const gates = [];
    for (let i = 0; i < 6; i++) {
      const z = 150 + i * 470;
      const x = 2350 + Math.sin(z * 0.0011) * 420;
      gates.push(ring(x, 120 + (i % 3) * 35, z, 0, 46));
    }
    return gates;
  }
  return [];
}

export const CARGO_TARGET = { x: 620, z: 700, name: "Port Sable beacon" };

export function newPlane() {
  return {
    x: 0, y: 230, z: -1500,
    heading: 0, pitch: 0, roll: 0,
    speed: 52,            // m/s
    throttle: 0.62,
    vy: 0,
    fuel: 100,            // percent
    damage: 0,            // percent; 100 is a write-off
    flaps: false,
    gearDown: true,
    onGround: false,
    stalled: false,
    propAngle: 0,
  };
}

export function newSortie(missionId) {
  const plane = newPlane();
  const sortie = {
    missionId,
    plane,
    rings: buildCourse(missionId),
    ringIndex: 0,
    score: 0,
    time: 0,
    state: "flying", // flying | landed | crashed | complete
    message: "",
    messageTimer: 0,
    crate: null,     // {x,y,z,vy,landed} once dropped
    crateCarried: missionId === "cargo",
    wind: missionId === "landing" ? { x: 7.5, z: 1.5 } : { x: 2.2, z: -0.8 },
    touchdown: null,
  };
  if (missionId === "canyon") {
    Object.assign(plane, { x: 2350 + Math.sin(-650 * 0.0011) * 420, y: 175, z: -650, heading: 0, speed: 58 });
  } else if (missionId === "landing") {
    // Offset final, a little high and fast, crosswind from the west.
    Object.assign(plane, { x: 260, y: 205, z: -2600, heading: -0.06, speed: 49, throttle: 0.34, flaps: true });
  } else if (missionId === "cargo") {
    Object.assign(plane, { x: -300, y: 300, z: -900, heading: 0.25 });
  }
  return sortie;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// One physics step. `input` carries -1..1 axes plus one-shot flags consumed by main.
export function stepFlight(sortie, input, dt) {
  const p = sortie.plane;
  if (sortie.state === "crashed") return;
  sortie.time += dt;
  if (sortie.messageTimer > 0) sortie.messageTimer -= dt;

  // Throttle and fuel: full power drinks, idle sips, empty means glide.
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);
  const burn = p.fuel > 0 ? 0.045 + p.throttle * p.throttle * 0.34 : 0;
  p.fuel = clamp(p.fuel - burn * dt, 0, 100);
  const power = p.fuel > 0 ? p.throttle : 0;

  // Control authority grows with airspeed; a stalled wing barely answers.
  const authority = clamp(p.speed / 46, 0.25, 1.15) * (p.stalled ? 0.35 : 1);
  p.roll += (input.roll * 1.55 * authority - p.roll * 2.6) * dt;
  p.roll = clamp(p.roll, -1.25, 1.25);
  p.pitch += (input.pitch * 0.85 * authority - p.pitch * 1.9) * dt;
  p.pitch = clamp(p.pitch, -0.62, 0.58);

  // Coordinated turn from bank, plus a whisper of rudder.
  const turnRate = Math.tan(p.roll) * 9.81 / Math.max(26, p.speed) + input.rudder * 0.12 * authority;
  p.heading += turnRate * dt;

  // Energy: thrust fights drag; climbing spends speed, diving buys it back.
  const flapDrag = p.flaps ? 2.6 : 0;
  const gearDrag = p.gearDown ? 1.1 : 0;
  const drag = 0.0042 * p.speed * p.speed + flapDrag + gearDrag + Math.abs(p.roll) * 3.2;
  const thrust = power * 26;
  p.speed += (thrust - drag - Math.sin(p.pitch) * 22) * dt;
  p.speed = clamp(p.speed, 0, 118);

  // Stall: below the wing's speed the nose drops and lift fades.
  const stallSpeed = p.flaps ? 24 : 31;
  p.stalled = !p.onGround && p.speed < stallSpeed;
  if (p.stalled) p.pitch = Math.max(-0.45, p.pitch - dt * 0.55); // nose drops, speed returns
  if (p.vy < 0) p.speed += -p.vy * dt * 0.32; // descending trades height for speed
  const lift = clamp((p.speed - stallSpeed * 0.55) / 26, 0, 1);
  const targetVy = Math.sin(p.pitch) * p.speed * lift - (1 - lift) * 13;
  p.vy += (targetVy - p.vy) * Math.min(1, dt * 2.4);

  // Move, with the wind pushing the airframe over the ground.
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  p.x += (fx * p.speed * Math.cos(p.pitch) + sortie.wind.x) * dt;
  p.z += (fz * p.speed * Math.cos(p.pitch) + sortie.wind.z) * dt;
  p.y += p.vy * dt;
  p.propAngle += dt * (6 + power * 46);

  // Soft world edge: a firm message and a gentle push home, never a wall.
  const distHome = Math.hypot(p.x, p.z - 400);
  if (distHome > WORLD_RADIUS) {
    const push = (distHome - WORLD_RADIUS) * dt * 0.25;
    p.x -= (p.x / distHome) * push;
    p.z -= ((p.z - 400) / distHome) * push;
    say(sortie, "Edge of the chart — turn back toward the Ember Coast.");
  }

  updateGround(sortie, dt);
  updateObjectives(sortie, dt);
}

function say(sortie, text) {
  if (sortie.message !== text || sortie.messageTimer <= 0) {
    sortie.message = text;
    sortie.messageTimer = 3.2;
  }
}

function updateGround(sortie, dt) {
  const p = sortie.plane;
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  const surface = surfaceAt(p.x, p.z);
  const deck = ground + 2.2; // fuselage sits a little above the surface
  if (p.y > deck) {
    p.onGround = false;
    return;
  }
  // Contact. Judge it the way a landing judge would.
  const sink = -p.vy;
  const bank = Math.abs(p.roll);
  const wasAirborne = !p.onGround;
  p.y = deck;
  p.onGround = true;
  if (wasAirborne && sortie.state === "flying") {
    const gentle = sink < 4.5 && bank < 0.22;
    const firm = sink < 8 && bank < 0.45;
    if (surface === "water") {
      // She is a seaplane: water is a runway, if you arrive politely.
      if (gentle || firm) {
        say(sortie, "Splashdown. The floats sing, the mail stays dry.");
        if (!gentle) p.damage = clamp(p.damage + 9, 0, 100);
      } else {
        crash(sortie, "You dug a float in. The coast guard sends a boat.");
        return;
      }
    } else if (surface === "runway" || surface === "grass-strip") {
      if (gentle) {
        say(sortie, "Greased it. The tower applauds, quietly.");
        sortie.score += 400;
      } else if (firm) {
        say(sortie, "Firm arrival. The gear earns its keep.");
        p.damage = clamp(p.damage + 12, 0, 100);
        sortie.score += 150;
      } else {
        crash(sortie, "That arrival bent more than the gear.");
        return;
      }
      if (sortie.missionId === "landing" && surface === "runway") {
        const along = Math.abs(p.z - RUNWAY.z);
        const centre = Math.abs(p.x - RUNWAY.x);
        sortie.touchdown = { sink, centre, along };
        sortie.score += Math.max(0, 600 - centre * 14 - Math.max(0, sink - 1.5) * 90);
        sortie.state = "complete";
        say(sortie, "Contract complete — precision landing logged.");
      }
    } else if (surface === "beach" && firm) {
      say(sortie, "Beach landing. Sandy, legal, undignified.");
      p.damage = clamp(p.damage + 16, 0, 100);
    } else if (gentle || firm) {
      // A rough-field arrival: bent, embarrassed, but walk-away-able.
      say(sortie, "Rough-field landing. The floats took the worst of it.");
      p.damage = clamp(p.damage + (gentle ? 18 : 38), 0, 100);
    } else {
      crash(sortie, "Terrain wins. It always had the home advantage.");
      return;
    }
  }
  // Rolling: drag bleeds speed, steering follows the rudder at taxi pace.
  p.vy = 0;
  p.pitch += (0 - p.pitch) * Math.min(1, dt * 3);
  p.roll += (0 - p.roll) * Math.min(1, dt * 3);
  const rollingDrag = surface === "water" ? 5.5 : 3.4;
  if (p.throttle < 0.55) p.speed = Math.max(0, p.speed - rollingDrag * dt);
  if (p.speed > 34 && p.pitch > 0.06) p.onGround = false; // rotate and lift off
  if (p.damage >= 100) crash(sortie, "The airframe has filed for retirement.");
}

function crash(sortie, text) {
  sortie.state = "crashed";
  sortie.plane.damage = 100;
  say(sortie, text + " Press R to fly again.");
}

function updateObjectives(sortie, dt) {
  const p = sortie.plane;
  // Rings: crossing the ring plane near its centre counts, quality by offset.
  const ring = sortie.rings[sortie.ringIndex];
  if (ring && sortie.state === "flying") {
    const dx = p.x - ring.x, dy = p.y - ring.y, dz = p.z - ring.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < ring.radius * 0.92) {
      const offset = Math.hypot(dx, dy, dz) / ring.radius;
      ring.passed = true;
      ring.quality = Math.max(0.2, 1 - offset);
      const points = Math.round(250 + ring.quality * 450);
      sortie.score += points;
      sortie.ringIndex++;
      if (sortie.ringIndex >= sortie.rings.length) {
        sortie.state = "complete";
        const timeBonus = Math.max(0, Math.round(900 - sortie.time * 4));
        sortie.score += timeBonus;
        say(sortie, `Course complete. Time bonus ${timeBonus}. Press R or pick a new contract.`);
      } else {
        say(sortie, `Ring ${sortie.ringIndex} of ${sortie.rings.length} — +${points}. Next ring marked.`);
      }
    }
  }
  // Cargo crate under canopy.
  const crate = sortie.crate;
  if (crate && !crate.landed) {
    crate.vy = Math.max(crate.vy - 9.81 * dt, -7.5); // canopy terminal rate
    crate.x += sortie.wind.x * 0.7 * dt;
    crate.z += sortie.wind.z * 0.7 * dt;
    crate.y += crate.vy * dt;
    const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
    if (crate.y <= ground + 1) {
      crate.y = ground + 1;
      crate.landed = true;
      const miss = Math.hypot(crate.x - CARGO_TARGET.x, crate.z - CARGO_TARGET.z);
      const points = Math.max(0, Math.round(1000 - miss * 2.4));
      sortie.score += points;
      sortie.state = "complete";
      say(sortie, miss < 60
        ? `Crate on the beacon, ${Math.round(miss)} m out. +${points}.`
        : `Crate down ${Math.round(miss)} m from the beacon. +${points}.`);
    }
  }
  if (p.fuel <= 0 && !p.onGround && sortie.state === "flying") {
    say(sortie, "Tanks dry. Glide her home, or put her on the water.");
  }
}

export function dropCrate(sortie) {
  const p = sortie.plane;
  if (!sortie.crateCarried || sortie.crate) return false;
  sortie.crateCarried = false;
  sortie.crate = { x: p.x, y: p.y - 3, z: p.z, vy: p.vy - 2, landed: false };
  say(sortie, "Crate away. Watch the canopy drift with the wind.");
  return true;
}

// Bearing and range to the current objective, for the HUD marker and minimap.
export function objective(sortie) {
  const p = sortie.plane;
  const ring = sortie.rings[sortie.ringIndex];
  let target = null;
  if (ring) target = { x: ring.x, y: ring.y, z: ring.z, label: `Ring ${sortie.ringIndex + 1}` };
  else if (sortie.missionId === "cargo" && !sortie.crate) {
    target = { x: CARGO_TARGET.x, y: 60, z: CARGO_TARGET.z, label: CARGO_TARGET.name };
  } else if (sortie.missionId === "landing") {
    target = { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z - 300, label: "Home strip" };
  } else if (sortie.missionId === "free") {
    target = { x: FAR_STRIP.x, y: FAR_STRIP.elevation, z: FAR_STRIP.z, label: "Farhaven strip" };
  }
  if (!target) return null;
  const dx = target.x - p.x, dz = target.z - p.z;
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { ...target, range: Math.hypot(dx, dz), bearing, relative: rel };
}

export function headingDegrees(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}
