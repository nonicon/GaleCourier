// Screenshot presets: ?shot=cover|cockpit|canyon|landing places the aeroplane
// in a real moment of each mission so the maker's screenshots are honest
// renders of the game's own code, framed the way a player would see them.

import { newSortie } from "./flight.js";

export const SHOT_NAMES = ["cover", "cockpit", "canyon", "landing"];

export function shotSortie(name) {
  if (name === "cover") {
    // Chase view banking toward the first ring, home island and strip below.
    const sortie = newSortie("rings");
    Object.assign(sortie.plane, {
      x: -250, y: 252, z: 850, heading: 0.2, pitch: 0.03, roll: 0.3,
      speed: 57, throttle: 0.72, fuel: 86,
    });
    sortie.score = 0;
    sortie.time = 38;
    return { sortie, camera: "chase" };
  }
  if (name === "cockpit") {
    // Pilot's seat, second ring framed in the windshield over the high ground.
    const sortie = newSortie("rings");
    sortie.rings[0].passed = true;
    sortie.ringIndex = 1;
    sortie.score = 640;
    sortie.time = 74;
    Object.assign(sortie.plane, {
      x: 430, y: 282, z: 1420, heading: 0.72, pitch: 0.02, roll: -0.16,
      speed: 59, throttle: 0.68, fuel: 79,
    });
    return { sortie, camera: "cockpit" };
  }
  if (name === "canyon") {
    // Low in the Ember canyon, first slalom gate ahead between the walls.
    const sortie = newSortie("canyon");
    sortie.rings[0].passed = true;
    sortie.rings[1].passed = true;
    sortie.ringIndex = 2;
    sortie.score = 1180;
    Object.assign(sortie.plane, {
      x: 2350 + Math.sin(660 * 0.0011) * 420, y: 172, z: 660,
      heading: 0.16, pitch: -0.02, roll: 0.24, speed: 66, throttle: 0.8, fuel: 88,
    });
    sortie.time = 47;
    return { sortie, camera: "chase" };
  }
  if (name === "landing") {
    // Crosswind final: flaps down, strip ahead, edge lights lit.
    const sortie = newSortie("landing");
    Object.assign(sortie.plane, {
      x: 430, y: 122, z: -920, heading: 0.02, pitch: -0.045, roll: -0.18,
      speed: 38, throttle: 0.3, fuel: 64, flaps: true, gearDown: true,
    });
    sortie.time = 96;
    return { sortie, camera: "chase" };
  }
  return null;
}
