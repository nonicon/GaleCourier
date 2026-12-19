// Software 3D renderer on a 2D canvas: painter-sorted terrain mesh, projected
// landmarks, sky rings and the runway. No engine, no assets — every pixel is
// drawn from the analytic world in world.js, so it runs offline anywhere.

import { CLOUDS, LANDMARKS, RUNWAY, FAR_STRIP, terrainHeight, treesNear } from "./world.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mix(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const HAZE = [246, 196, 140]; // late-afternoon horizon glow

// Camera basis from heading/pitch/roll. Forward, right and up as world vectors.
export function cameraBasis(heading, pitch, roll) {
  const sh = Math.sin(heading), ch = Math.cos(heading);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const fwd = [sh * cp, sp, ch * cp];
  const right0 = [ch, 0, -sh];
  const up0 = [fwd[1] * right0[2] - fwd[2] * right0[1],
               fwd[2] * right0[0] - fwd[0] * right0[2],
               fwd[0] * right0[1] - fwd[1] * right0[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = right0.map((v, i) => v * cr + up0[i] * sr);
  const up = up0.map((v, i) => v * cr - right0[i] * sr);
  return { fwd, right, up };
}

export function makeCamera(plane, mode, w, h) {
  const chase = mode === "chase";
  const heading = plane.heading;
  const pitch = chase ? plane.pitch * 0.5 - 0.055 : plane.pitch;
  const roll = chase ? plane.roll * 0.55 : plane.roll;
  const back = chase ? 34 : 0;
  const lift = chase ? 10.5 : 1.6;
  const pos = {
    x: plane.x - Math.sin(heading) * back,
    y: plane.y + lift,
    z: plane.z - Math.cos(heading) * back,
  };
  return { pos, heading, pitch, roll, basis: cameraBasis(heading, pitch, roll), focal: h * 0.88, w, h };
}

// Project a world point. Returns {x, y, depth} in screen space, or null behind.
export function project(cam, x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  const { fwd, right, up } = cam.basis;
  const depth = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
  if (depth < 2) return null;
  const sx = dx * right[0] + dy * right[1] + dz * right[2];
  const sy = dx * up[0] + dy * up[1] + dz * up[2];
  return {
    x: cam.w / 2 + (sx / depth) * cam.focal,
    y: cam.h / 2 - (sy / depth) * cam.focal,
    depth,
    scale: cam.focal / depth,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Terrain colour by height, slope and a patchwork tint from position.
function terrainColour(x, z, height, slope, time) {
  let c;
  if (height < 0.5) {
    // Sea: teal deepening away from shore, with a moving sun glitter.
    const depthShade = clamp(-height / 30, 0, 1);
    c = mix([64, 168, 178], [18, 92, 128], depthShade);
    const glitter = Math.sin(x * 0.05 + z * 0.11 + time * 1.7) * Math.sin(z * 0.043 - time);
    if (glitter > 0.9) c = mix(c, [255, 226, 170], 0.3);
  } else if (height < 4) {
    c = [232, 205, 150]; // sand
  } else if (height < 70) {
    const field = Math.sin(Math.floor(x / 175) * 12.9898 + Math.floor(z / 175) * 78.233) * 0.5 + 0.5;
    c = mix([92, 148, 76], [122, 166, 84], field); // meadow patchwork
    if (field > 0.88) c = mix(c, [188, 164, 96], 0.72); // harvested field
  } else if (height < 190) {
    c = mix([70, 128, 72], [104, 116, 78], (height - 70) / 120); // forested slopes
  } else if (height < 330) {
    c = mix([128, 96, 72], [168, 104, 66], (height - 190) / 140); // ember rock
  } else {
    c = mix([176, 122, 88], [238, 232, 224], clamp((height - 330) / 130, 0, 1)); // pale summit
  }
  // Slope shading: steep faces catch the low sun differently.
  const shade = clamp(1 - slope * 0.55, 0.55, 1.12);
  return [clamp(c[0] * shade, 0, 255), clamp(c[1] * shade, 0, 255), clamp(c[2] * shade, 0, 255)];
}

function drawSky(ctx, cam, time) {
  const { w, h } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#2e6fb4");
  grad.addColorStop(0.42, "#7fb2d9");
  grad.addColorStop(0.68, "#f2c48d");
  grad.addColorStop(1, "#e8906a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun low in the west, with a soft halo.
  const sun = project(cam, cam.pos.x - 9000, cam.pos.y + 1150, cam.pos.z + 2600);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, h * 0.42);
    halo.addColorStop(0, "rgba(255,244,200,0.95)");
    halo.addColorStop(0.12, "rgba(255,214,140,0.55)");
    halo.addColorStop(1, "rgba(255,190,120,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, h * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3cf";
    ctx.fill();
  }
  void time;
}

function drawTerrain(ctx, cam, time) {
  const step = 100;
  const radius = 2900;
  const cx = Math.round(cam.pos.x / step) * step;
  const cz = Math.round(cam.pos.z / step) * step;
  const n = Math.floor(radius / step);
  // Height grid first, then cells sorted far to near.
  const heights = [];
  for (let iz = -n; iz <= n; iz++) {
    heights.push([]);
    for (let ix = -n; ix <= n; ix++) {
      heights[iz + n].push(terrainHeight(cx + ix * step, cz + iz * step));
    }
  }
  const cells = [];
  for (let iz = -n; iz < n; iz++) {
    for (let ix = -n; ix < n; ix++) {
      const x = cx + ix * step, z = cz + iz * step;
      const mx = x + step / 2, mz = z + step / 2;
      const dx = mx - cam.pos.x, dz = mz - cam.pos.z;
      const dist2 = dx * dx + dz * dz;
      if (dist2 > radius * radius) continue;
      // Skip cells behind the camera.
      const ahead = dx * cam.basis.fwd[0] + dz * cam.basis.fwd[2];
      if (ahead < -step * 1.6) continue;
      cells.push({ ix, iz, x, z, dist2 });
    }
  }
  cells.sort((a, b) => b.dist2 - a.dist2);
  for (const cell of cells) {
    const { ix, iz, x, z } = cell;
    const h00 = heights[iz + n][ix + n], h10 = heights[iz + n][ix + n + 1];
    const h01 = heights[iz + n + 1][ix + n], h11 = heights[iz + n + 1][ix + n + 1];
    const pts = [
      project(cam, x, Math.max(h00, 0), z),
      project(cam, x + step, Math.max(h10, 0), z),
      project(cam, x + step, Math.max(h11, 0), z + step),
      project(cam, x, Math.max(h01, 0), z + step),
    ];
    if (pts.some((p) => !p)) continue;
    const meanH = (h00 + h10 + h01 + h11) / 4;
    const slope = clamp((Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11)) / step, 0, 1.4);
    let colour = terrainColour(x + step / 2, z + step / 2, meanH, slope, time);
    const dist = Math.sqrt(cell.dist2);
    colour = mix(colour, HAZE, clamp((dist - 900) / 2600, 0, 0.72));
    poly(ctx, pts, rgb(colour));
    // A whisper of facet edge keeps the low-poly read at distance.
    ctx.strokeStyle = "rgba(40,60,50,0.05)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// A flat quad on the ground in strip-local coordinates (along, across).
function groundQuad(ctx, cam, strip, a0, a1, c0, c1, fill) {
  const s = Math.sin(strip.heading), c = Math.cos(strip.heading);
  const corner = (along, across) => project(
    cam,
    strip.x + along * s + across * c,
    strip.elevation + 0.4,
    strip.z + along * c - across * s,
  );
  const pts = [corner(a0, c0), corner(a1, c0), corner(a1, c1), corner(a0, c1)];
  if (pts.some((p) => !p)) return;
  poly(ctx, pts, fill);
}

function drawStrip(ctx, cam, strip, paved, time) {
  const L = strip.length / 2, W = strip.width / 2;
  groundQuad(ctx, cam, strip, -L - 14, L + 14, -W - 10, W + 10, paved ? "#5b6068" : "#7d9a58");
  groundQuad(ctx, cam, strip, -L, L, -W, W, paved ? "#3c4149" : "#8fae62");
  // Threshold bars and centreline dashes.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    groundQuad(ctx, cam, strip, -L + 8, -L + 46, i * W * 0.24 - 2.4, i * W * 0.24 + 2.4, "#f4f1e6");
    groundQuad(ctx, cam, strip, L - 46, L - 8, i * W * 0.24 - 2.4, i * W * 0.24 + 2.4, "#f4f1e6");
  }
  for (let a = -L + 80; a < L - 60; a += 90) {
    groundQuad(ctx, cam, strip, a, a + 42, -1.6, 1.6, "#f8e9b8");
  }
  // Edge lights, lit and twinkling in the evening.
  for (let a = -L; a <= L; a += 90) {
    for (const side of [-1, 1]) {
      const s = Math.sin(strip.heading), c = Math.cos(strip.heading);
      const p = project(cam,
        strip.x + a * s + side * (W + 4) * c,
        strip.elevation + 1.6,
        strip.z + a * c - side * (W + 4) * s);
      if (!p) continue;
      const tw = 0.75 + 0.25 * Math.sin(time * 3 + a * 0.05 + side);
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(2.6 * p.scale * 10, 1.2, 5), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,205,110,${tw})`;
      ctx.fill();
    }
  }
}

function drawBox(ctx, cam, x, z, wdt, dep, hgt, heading, wall, roof) {
  const s = Math.sin(heading), c = Math.cos(heading);
  const base = Math.max(terrainHeight(x, z), 0);
  const corner = (along, across, y) => project(
    cam, x + along * s + across * c, base + y, z + along * c - across * s);
  const a = corner(-dep / 2, -wdt / 2, 0), b = corner(dep / 2, -wdt / 2, 0);
  const cc = corner(dep / 2, wdt / 2, 0), d = corner(-dep / 2, wdt / 2, 0);
  const a2 = corner(-dep / 2, -wdt / 2, hgt), b2 = corner(dep / 2, -wdt / 2, hgt);
  const c2 = corner(dep / 2, wdt / 2, hgt), d2 = corner(-dep / 2, wdt / 2, hgt);
  const ridge1 = corner(-dep / 2, 0, hgt * 1.45), ridge2 = corner(dep / 2, 0, hgt * 1.45);
  if ([a, b, cc, d, a2, b2, c2, d2, ridge1, ridge2].some((p) => !p)) return;
  poly(ctx, [a, b, b2, a2], wall);
  poly(ctx, [b, cc, c2, b2], wall);
  poly(ctx, [cc, d, d2, c2], wall);
  poly(ctx, [d, a, a2, d2], wall);
  poly(ctx, [a2, b2, ridge2, ridge1], roof);
  poly(ctx, [c2, d2, ridge1, ridge2], roof);
}

function drawLandmark(ctx, cam, lm, time) {
  const ground = Math.max(terrainHeight(lm.x, lm.z), 0);
  const p = project(cam, lm.x, ground, lm.z);
  if (!p || p.depth > 3400) return;
  if (lm.kind === "lighthouse") {
    const top = project(cam, lm.x, ground + 58, lm.z);
    if (!top) return;
    const wdt = clamp(7 * p.scale, 2, 26);
    for (let i = 0; i < 5; i++) {
      const y0 = lerp(p.y, top.y, i / 5), y1 = lerp(p.y, top.y, (i + 1) / 5);
      const w0 = wdt * (1 - i * 0.09), w1 = wdt * (1 - (i + 1) * 0.09);
      poly(ctx, [
        { x: p.x - w0, y: y0 }, { x: p.x + w0, y: y0 },
        { x: top.x + w1, y: y1 }, { x: top.x - w1, y: y1 },
      ], i % 2 ? "#c8452c" : "#f2ead8");
    }
    // Rotating beam.
    const ang = time * 0.7;
    const beamEnd = project(cam, lm.x + Math.sin(ang) * 700, ground + 54, lm.z + Math.cos(ang) * 700);
    if (beamEnd) {
      const grad = ctx.createLinearGradient(top.x, top.y, beamEnd.x, beamEnd.y);
      grad.addColorStop(0, "rgba(255,240,180,0.5)");
      grad.addColorStop(1, "rgba(255,240,180,0)");
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(beamEnd.x, beamEnd.y - 26);
      ctx.lineTo(beamEnd.x, beamEnd.y + 26);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(top.x, top.y, clamp(4 * top.scale, 2, 9), 0, Math.PI * 2);
    ctx.fillStyle = "#ffe9a8";
    ctx.fill();
  } else if (lm.kind === "hangar") {
    drawBox(ctx, cam, lm.x, lm.z, 54, 78, 17, 0, "#8a6f52", "#b5542f");
  } else if (lm.kind === "tower") {
    drawBox(ctx, cam, lm.x, lm.z, 15, 15, 34, 0.4, "#e8e0cc", "#37506b");
    const cab = project(cam, lm.x, ground + 40, lm.z);
    if (cab) {
      const s = clamp(11 * cab.scale, 3, 30);
      ctx.fillStyle = "#20384f";
      ctx.fillRect(cab.x - s, cab.y - s * 0.55, s * 2, s * 1.1);
      ctx.fillStyle = "rgba(160,220,255,0.85)";
      ctx.fillRect(cab.x - s * 0.85, cab.y - s * 0.4, s * 1.7, s * 0.5);
    }
  } else if (lm.kind === "turbine") {
    const hub = project(cam, lm.x, ground + 74, lm.z);
    if (!hub) return;
    ctx.strokeStyle = "#eef0ea";
    ctx.lineWidth = clamp(2.4 * p.scale, 1, 6);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    const blade = clamp(34 * hub.scale, 4, 90);
    ctx.lineWidth = clamp(1.6 * hub.scale, 1, 4);
    for (let i = 0; i < 3; i++) {
      const a = time * 1.9 + i * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
      ctx.stroke();
    }
  } else if (lm.kind === "village") {
    for (let i = 0; i < 9; i++) {
      const ox = ((i * 67) % 190) - 95, oz = ((i * 113) % 170) - 85;
      drawBox(ctx, cam, lm.x + ox, lm.z + oz, 20 + (i % 3) * 7, 24, 11 + (i % 4) * 3,
        i * 0.7, i % 2 ? "#e6d7ba" : "#d9c8a8", i % 3 ? "#a34a2e" : "#5d7484");
    }
  } else if (lm.kind === "boat") {
    const bob = Math.sin(time * 1.3 + lm.x) * 0.7;
    const hull = project(cam, lm.x, bob + 2, lm.z);
    const mast = project(cam, lm.x, bob + 30, lm.z);
    if (!hull || !mast) return;
    const s = clamp(16 * hull.scale, 2, 44);
    poly(ctx, [
      { x: hull.x - s, y: hull.y }, { x: hull.x + s, y: hull.y },
      { x: hull.x + s * 0.7, y: hull.y + s * 0.32 }, { x: hull.x - s * 0.7, y: hull.y + s * 0.32 },
    ], "#7a3b28");
    ctx.strokeStyle = "#4a3428";
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath(); ctx.moveTo(hull.x, hull.y); ctx.lineTo(mast.x, mast.y); ctx.stroke();
    poly(ctx, [
      { x: mast.x, y: mast.y }, { x: hull.x + s * 0.85, y: hull.y - s * 0.1 },
      { x: hull.x + s * 0.08, y: hull.y - s * 0.1 },
    ], "rgba(250,246,235,0.95)");
  }
}

function drawTrees(ctx, cam) {
  const trees = treesNear(cam.pos.x, cam.pos.z, 1500);
  const drawn = [];
  for (const t of trees) {
    const p = project(cam, t.x, t.y, t.z);
    if (p && p.depth < 1600) drawn.push({ t, p });
  }
  drawn.sort((a, b) => b.p.depth - a.p.depth);
  for (const { t, p } of drawn) {
    const hgt = clamp(t.size * p.scale, 2, 90);
    const wdt = hgt * 0.42;
    ctx.fillStyle = "#5a4230";
    ctx.fillRect(p.x - wdt * 0.07, p.y - hgt * 0.22, wdt * 0.14, hgt * 0.22);
    const green = t.hue > 0.3 ? "#2f6b3e" : "#3f7d46";
    for (let layer = 0; layer < 3; layer++) {
      const ly = p.y - hgt * (0.18 + layer * 0.26);
      const lw = wdt * (1 - layer * 0.26);
      poly(ctx, [
        { x: p.x - lw / 2, y: ly }, { x: p.x + lw / 2, y: ly },
        { x: p.x, y: ly - hgt * 0.42 },
      ], green);
    }
  }
}

function drawClouds(ctx, cam, time) {
  const clouds = CLOUDS.map((c) => {
    const x = c.x + ((time * 6 + c.seed * 100) % 900) - 450;
    return { c, p: project(cam, x, c.y, c.z) };
  }).filter((o) => o.p && o.p.depth < 6000);
  clouds.sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of clouds) {
    const s = clamp(c.size * p.scale, 6, 340);
    const alpha = clamp(0.4 - p.depth / 11000, 0.12, 0.4);
    for (let i = 0; i < c.puffs; i++) {
      const ox = Math.sin(c.seed + i * 2.1) * s * 0.42;
      const oy = Math.cos(c.seed * 2 + i * 1.7) * s * 0.1;
      const r = s * (0.34 - Math.abs(i - c.puffs / 2) * 0.045);
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.3, r * 0.1, p.x + ox, p.y + oy, r);
      grad.addColorStop(0, `rgba(255,250,242,${alpha})`);
      grad.addColorStop(0.75, `rgba(248,226,205,${alpha * 0.75})`);
      grad.addColorStop(1, "rgba(248,226,205,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * 1.35, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRing(ctx, cam, ring, isNext, time) {
  const s = Math.sin(ring.heading), c = Math.cos(ring.heading);
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const across = Math.cos(a) * ring.radius;
    const up = Math.sin(a) * ring.radius;
    const p = project(cam, ring.x + across * c, ring.y + up, ring.z - across * s);
    if (!p) return;
    pts.push(p);
  }
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (!centre) return;
  // Light pillar so the next objective reads from across the island.
  if (isNext) {
    const base = project(cam, ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
    if (base) {
      const grad = ctx.createLinearGradient(centre.x, centre.y, base.x, base.y);
      grad.addColorStop(0, "rgba(255,190,80,0.4)");
      grad.addColorStop(1, "rgba(255,190,80,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = clamp(9 * centre.scale, 2, 22);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(base.x, base.y); ctx.stroke();
    }
  }
  const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 4) : 0.55;
  const colour = ring.passed ? "rgba(110,230,160,0.5)"
    : isNext ? `rgba(255,176,66,${pulse})` : "rgba(120,220,255,0.65)";
  ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = colour;
  ctx.lineWidth = clamp(3.4 * centre.scale, 2, 15);
  ctx.shadowColor = colour;
  ctx.shadowBlur = isNext ? 18 : 6;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Chevrons on the next ring point the way through.
  if (isNext) {
    ctx.fillStyle = `rgba(255,214,130,${pulse})`;
    for (let i = 0; i < 4; i++) {
      const a = time * 1.4 + i * Math.PI / 2;
      const idx = Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * 40);
      const p = pts[(idx + 40) % 40];
      const r = clamp(4.5 * centre.scale, 2.5, 11);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCrate(ctx, cam, crate, time) {
  if (!crate) return;
  const p = project(cam, crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(3.2 * p.scale, 2, 26);
  if (!crate.landed) {
    // Canopy arc and shroud lines.
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 2.6, s * 2.1, Math.PI, 0);
    ctx.fillStyle = "#e4572e";
    ctx.fill();
    ctx.strokeStyle = "rgba(240,240,230,0.9)";
    ctx.lineWidth = 1;
    for (const side of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * s * 2, p.y - s * 2.6);
      ctx.lineTo(p.x, p.y - s * 0.6);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#9a6b3f";
  ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.strokeStyle = "#6e4a28";
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
  void time;
}

// Wingtip vapour and splash particles, pooled in module state.
const particles = [];
export function spawnParticle(x, y, z, vx, vy, vz, life, colour, size) {
  if (particles.length > 420) particles.shift();
  particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, colour, size });
}
function drawParticles(ctx, cam, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= dt * 2.2;
    const p = project(cam, pt.x, pt.y, pt.z);
    if (!p) continue;
    const a = clamp(pt.life / pt.maxLife, 0, 1) * 0.55;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(pt.size * p.scale, 1, 16), 0, Math.PI * 2);
    ctx.fillStyle = pt.colour.replace("A", a.toFixed(3));
    ctx.fill();
  }
}

// Full scene pass. HUD and the aircraft overlay are drawn by their own modules.
export function drawScene(ctx, cam, sortie, time, dt) {
  drawSky(ctx, cam, time);
  drawClouds(ctx, cam, time);
  drawTerrain(ctx, cam, time);
  drawStrip(ctx, cam, RUNWAY, true, time);
  drawStrip(ctx, cam, FAR_STRIP, false, time);
  const landmarks = LANDMARKS
    .map((lm) => ({ lm, d: Math.hypot(lm.x - cam.pos.x, lm.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { lm } of landmarks) drawLandmark(ctx, cam, lm, time);
  drawTrees(ctx, cam);
  // Rings far to near so the next one sits on top.
  const rings = sortie.rings
    .map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.pos.x, ring.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of rings) drawRing(ctx, cam, ring, i === sortie.ringIndex, time);
  drawCrate(ctx, cam, sortie.crate, time);
  drawParticles(ctx, cam, dt);
}
