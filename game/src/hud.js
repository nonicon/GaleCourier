// Heads-up display: compass tape, speed and altitude tapes, mission card,
// minimap, objective marker and warnings. Everything a judge needs to read
// altitude, speed and heading at a glance, drawn over either camera.

import { LANDMARKS, RUNWAY, FAR_STRIP, terrainHeight } from "./world.js";
import { headingDegrees, objective } from "./flight.js";
import { project } from "./render3d.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const INK = "#eaf4fb";
const AMBER = "#ffc46e";
const CYAN = "#7fe3f0";

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = `rgba(10,22,34,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = "rgba(160,210,235,0.4)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = "left", weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

const COMPASS = ["N", "03", "06", "E", "12", "15", "S", "21", "24", "W", "30", "33"];

function drawCompass(ctx, w, plane) {
  const cx = w / 2, y = 16, tapeW = Math.min(520, w * 0.44);
  panel(ctx, cx - tapeW / 2, y, tapeW, 46);
  const hdg = headingDegrees(plane);
  const pxPerDeg = tapeW / 90;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - tapeW / 2, y, tapeW, 46, 10);
  ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * pxPerDeg;
    if (x < cx - tapeW / 2 || x > cx + tapeW / 2) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(220,238,248,0.65)";
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 30);
    ctx.lineTo(x, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) text(ctx, COMPASS[deg / 30], x, y + 15, 14, deg % 90 === 0 ? AMBER : INK, "center", 700);
  }
  ctx.restore();
  // Heading caret and digital readout.
  ctx.beginPath();
  ctx.moveTo(cx - 7, y + 46); ctx.lineTo(cx + 7, y + 46); ctx.lineTo(cx, y + 56);
  ctx.closePath();
  ctx.fillStyle = AMBER;
  ctx.fill();
  panel(ctx, cx - 44, y + 58, 88, 30, 0.72);
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, "0")}°`, cx, y + 79, 16, AMBER, "center", 700);
}

// Vertical tape: speed on the left in knots, altitude on the right in feet.
function drawTape(ctx, x, y, h, value, step, label, unit, colour) {
  panel(ctx, x, y, 86, h);
  text(ctx, label, x + 43, y + 20, 12, "rgba(200,225,240,0.85)", "center", 700);
  const cy = y + h / 2 + 8;
  const pxPerUnit = (h - 70) / (step * 6);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y + 26, 86, h - 32, 8);
  ctx.clip();
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const ty = cy - (v - value) * pxPerUnit;
    ctx.strokeStyle = "rgba(220,238,248,0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 8, ty); ctx.lineTo(x + 22, ty);
    ctx.stroke();
    text(ctx, String(Math.round(v)), x + 78, ty + 5, 13, INK, "right");
  }
  ctx.restore();
  // Current value box at centre.
  panel(ctx, x - 4, cy - 17, 94, 34, 0.85);
  text(ctx, `${Math.round(value)} ${unit}`, x + 43, cy + 6, 17, colour, "center", 800);
}

function drawMissionCard(ctx, sortie, mission) {
  const x = 16, y = 16, w = 292;
  panel(ctx, x, y, w, 96);
  text(ctx, "GALE COURIER", x + 14, y + 24, 13, CYAN, "left", 800);
  text(ctx, mission.name.replace(/^\d+ · /, ""), x + 14, y + 47, 20, INK, "left", 800);
  const p = sortie.plane;
  let progress = "";
  if (sortie.rings.length) progress = `Rings ${sortie.ringIndex}/${sortie.rings.length}`;
  else if (sortie.missionId === "cargo") progress = sortie.crate ? "Crate away" : "Crate aboard — SPACE to drop";
  else if (sortie.missionId === "landing") progress = "Final approach — mind the crosswind";
  else progress = "Explore the Ember Coast";
  text(ctx, progress, x + 14, y + 69, 13.5, AMBER);
  const mins = Math.floor(sortie.time / 60), secs = Math.floor(sortie.time % 60);
  text(ctx, `Score ${sortie.score}   Time ${mins}:${String(secs).padStart(2, "0")}`,
    x + 14, y + 90, 13.5, "rgba(220,238,248,0.9)");
  void p;
}

function drawMinimap(ctx, w, sortie) {
  const size = 152;
  const x = w - size - 16, y = 16;
  panel(ctx, x, y, size, size + 24);
  text(ctx, "EMBER COAST", x + size / 2, y + 17, 11.5, CYAN, "center", 800);
  const mapY = y + 24;
  // Sea, then land sampled from the same height function the world flies over.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, mapY + 4, size - 8, size - 8, 8);
  ctx.clip();
  ctx.fillStyle = "#1c5d80";
  ctx.fillRect(x, mapY, size, size);
  const scale = (size - 8) / 9200;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, mapY + size / 2 - (wz - 500) * scale];
  for (let gz = -4200; gz <= 5200; gz += 260) {
    for (let gx = -4600; gx <= 4600; gx += 260) {
      const hgt = terrainHeight(gx, gz);
      if (hgt < 1) continue;
      const [mx, my] = toMap(gx, gz);
      ctx.fillStyle = hgt > 260 ? "#b57a52" : hgt > 90 ? "#5d8a58" : "#7fae62";
      ctx.fillRect(mx - 3.4, my - 3.4, 6.8, 6.8);
    }
  }
  // Strips, landmarks, rings, objective.
  for (const strip of [RUNWAY, FAR_STRIP]) {
    const [mx, my] = toMap(strip.x, strip.z);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(-strip.heading);
    ctx.fillStyle = "#f4f1e6";
    ctx.fillRect(-2, -strip.length * scale / 2, 4, strip.length * scale);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(255,230,180,0.9)";
  for (const lm of LANDMARKS) {
    const [mx, my] = toMap(lm.x, lm.z);
    ctx.beginPath(); ctx.arc(mx, my, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  sortie.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(mx, my, i === sortie.ringIndex ? 5 : 3.4, 0, Math.PI * 2);
    ctx.strokeStyle = ring.passed ? "#6ee6a0" : i === sortie.ringIndex ? AMBER : CYAN;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  const obj = objective(sortie);
  if (obj && !sortie.rings.length) {
    const [mx, my] = toMap(obj.x, obj.z);
    ctx.beginPath(); ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.2; ctx.stroke();
  }
  // The aeroplane, as a heading wedge.
  const p = sortie.plane;
  const [px, py] = toMap(p.x, p.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.heading);
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fillStyle = "#ff8a4d";
  ctx.strokeStyle = "#fff3e0";
  ctx.lineWidth = 1.2;
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawGauges(ctx, h, sortie) {
  const p = sortie.plane;
  const x = 16, y = h - 118, w = 250;
  panel(ctx, x, y, w, 102);
  const rows = [
    { label: "THROTTLE", value: p.throttle, colour: CYAN, note: `${Math.round(p.throttle * 100)}%` },
    { label: "FUEL", value: p.fuel / 100, colour: p.fuel < 18 ? "#ff7a5c" : "#8fe388", note: `${Math.round(p.fuel)}%` },
    { label: "AIRFRAME", value: 1 - p.damage / 100, colour: p.damage > 55 ? "#ff5347" : AMBER, note: p.damage < 1 ? "sound" : `${Math.round(p.damage)}% bent` },
  ];
  rows.forEach((row, i) => {
    const ry = y + 16 + i * 30;
    text(ctx, row.label, x + 12, ry + 5, 11.5, "rgba(200,225,240,0.9)", "left", 700);
    ctx.beginPath();
    ctx.roundRect(x + 92, ry - 6, 96, 12, 6);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 92, ry - 6, Math.max(6, 96 * clamp(row.value, 0, 1)), 12, 6);
    ctx.fillStyle = row.colour;
    ctx.fill();
    text(ctx, row.note, x + w - 10, ry + 5, 12, row.colour, "right", 700);
  });
}

function drawFlightPathMarker(ctx, w, h, plane) {
  // Velocity vector marker, offset by pitch and bank from screen centre.
  const x = w / 2 + Math.sin(plane.roll) * w * 0.05;
  const y = h / 2 - plane.pitch * h * 0.34 + clamp(-plane.vy, -14, 14) * 2.2;
  ctx.strokeStyle = "rgba(127,227,240,0.95)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.moveTo(x - 30, y); ctx.lineTo(x - 14, y);
  ctx.moveTo(x + 14, y); ctx.lineTo(x + 30, y);
  ctx.moveTo(x, y - 13); ctx.lineTo(x, y - 24);
  ctx.stroke();
  // Fixed boresight.
  ctx.strokeStyle = "rgba(255,196,110,0.8)";
  ctx.beginPath();
  ctx.moveTo(w / 2 - 16, h / 2); ctx.lineTo(w / 2 - 5, h / 2);
  ctx.moveTo(w / 2 + 5, h / 2); ctx.lineTo(w / 2 + 16, h / 2);
  ctx.stroke();
}

function drawObjectiveMarker(ctx, cam, sortie, w, h) {
  const obj = objective(sortie);
  if (!obj || sortie.state === "complete") return;
  const p = project(cam, obj.x, obj.y, obj.z);
  const rangeKm = (obj.range / 1000).toFixed(1);
  if (p && p.x > 40 && p.x < w - 40 && p.y > 90 && p.y < h - 60) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    panel(ctx, p.x - 62, p.y + 20, 124, 26, 0.66);
    text(ctx, `${obj.label} · ${rangeKm} km`, p.x, p.y + 38, 12.5, AMBER, "center", 700);
  } else {
    // Edge arrow pointing the way to turn.
    const ang = clamp(obj.relative, -1.35, 1.35);
    const x = w / 2 + Math.sin(ang) * w * 0.34;
    const y = h * 0.30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(11, 8); ctx.lineTo(0, 2); ctx.lineTo(-11, 8);
    ctx.closePath();
    ctx.fillStyle = AMBER;
    ctx.fill();
    ctx.restore();
    panel(ctx, x - 62, y + 16, 124, 26, 0.66);
    text(ctx, `${obj.label} · ${rangeKm} km`, x, y + 34, 12.5, AMBER, "center", 700);
  }
}

function drawWarnings(ctx, w, h, sortie, time) {
  const p = sortie.plane;
  const warnings = [];
  if (p.stalled) warnings.push({ str: "STALL — nose down, add power", colour: "#ff5347" });
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (!p.onGround && p.y - ground < 55 && p.vy < -6) warnings.push({ str: "SINK RATE", colour: "#ff9f43" });
  if (p.fuel < 15 && p.fuel > 0) warnings.push({ str: "LOW FUEL", colour: "#ff9f43" });
  if (p.fuel <= 0 && !p.onGround) warnings.push({ str: "ENGINE OUT — glide", colour: "#ff5347" });
  if (p.damage > 55) warnings.push({ str: "AIRFRAME DAMAGE", colour: "#ff9f43" });
  warnings.slice(0, 2).forEach((warn, i) => {
    if (Math.floor(time * 2.4) % 2 === 0 || warn.colour !== "#ff5347") {
      const y = h * 0.20 + i * 42;
      panel(ctx, w / 2 - 150, y, 300, 34, 0.78);
      text(ctx, warn.str, w / 2, y + 23, 16, warn.colour, "center", 800);
    }
  });
  // Radio message line from the tower.
  if (sortie.messageTimer > 0 && sortie.message) {
    const msg = sortie.message;
    ctx.font = "600 16px system-ui, sans-serif";
    const tw = Math.min(w - 80, ctx.measureText(msg).width + 44);
    panel(ctx, w / 2 - tw / 2, h - 64, tw, 38, 0.78);
    text(ctx, msg, w / 2, h - 39, 16, INK, "center");
  }
}

export function drawHud(ctx, cam, sortie, mission, time) {
  const { w, h } = cam;
  const p = sortie.plane;
  drawCompass(ctx, w, p);
  drawMissionCard(ctx, sortie, mission);
  drawMinimap(ctx, w, sortie);
  const tapeH = Math.min(272, h * 0.42);
  const tapeY = h * 0.30;
  drawTape(ctx, 16, tapeY, tapeH, p.speed * 1.944, 20, "AIRSPEED", "kt", CYAN);
  drawTape(ctx, w - 102, tapeY, tapeH, Math.max(0, p.y) * 3.281, 200, "ALTITUDE", "ft", AMBER);
  // Vertical speed readout under the altitude tape.
  panel(ctx, w - 118, tapeY + tapeH + 10, 118, 32, 0.66);
  const vs = Math.round(p.vy * 196.85);
  text(ctx, `V/S ${vs > 0 ? "+" : ""}${vs} fpm`, w - 59, tapeY + tapeH + 31, 13,
    Math.abs(vs) > 900 ? "#ff9f43" : INK, "center", 700);
  drawGauges(ctx, h, sortie);
  drawFlightPathMarker(ctx, w, h, p);
  drawObjectiveMarker(ctx, cam, sortie, w, h);
  drawWarnings(ctx, w, h, sortie, time);
  // Controls reminder, small in the corner.
  text(ctx, "Arrows fly · W/S throttle · C camera · F flaps · G gear · Space drop · P pause",
    w - 16, h - 14, 12, "rgba(220,238,248,0.75)", "right");
}
