// Gale Courier — Ember Coast. Boot, game loop, menus and mission flow.
// Fly a courier seaplane: thread sky rings, drop the mail, thread the canyon,
// and grease the crosswind landing. Keyboard and mouse, fully offline.

import { MISSIONS, newSortie, stepFlight, dropCrate } from "./flight.js";
import { makeCamera, drawScene, spawnParticle } from "./render3d.js";
import { drawChasePlane, drawCockpit } from "./aircraft.js";
import { drawHud } from "./hud.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { shotSortie } from "./shots.js";
import { terrainHeight } from "./world.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const input = createInput(canvas);
const audio = createAudio();

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(1.6, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
resize();

// Screenshot mode freezes a real sortie in place for the maker's captures.
const params = new URLSearchParams(location.search);
const shot = shotSortie(params.get("shot") || "");

let mode = shot ? "flying" : "menu"; // menu | flying | paused
let missionIndex = shot ? Math.max(0, MISSIONS.findIndex((m) => m.id === shot.sortie.missionId)) : 0;
let sortie = shot ? shot.sortie : newSortie(MISSIONS[0].id);
let cameraMode = shot ? shot.camera : "chase";
let menuCards = [];
let bestScores = loadBest();

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem("gale-courier-best") || "{}");
  } catch {
    return {};
  }
}
function saveBest() {
  try {
    localStorage.setItem("gale-courier-best", JSON.stringify(bestScores));
  } catch { /* private mode: scores simply do not persist */ }
}

function startMission(index) {
  missionIndex = index;
  sortie = newSortie(MISSIONS[index].id);
  cameraMode = "chase";
  mode = "flying";
  audio.start();
  statusEl.textContent = `${MISSIONS[index].name}. ${MISSIONS[index].brief}`;
}

function handleEvents() {
  for (const code of input.drainEvents()) {
    if (code === "PointerDown") audio.start();
    if (shot) continue;
    if (mode === "menu") {
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].indexOf(code);
      if (digit >= 0) startMission(digit);
      else if (code === "Enter" || code === "Space") startMission(missionIndex);
      continue;
    }
    const plane = sortie.plane;
    if (code === "KeyC") cameraMode = cameraMode === "chase" ? "cockpit" : "chase";
    else if (code === "KeyF") plane.flaps = !plane.flaps;
    else if (code === "KeyG") plane.gearDown = !plane.gearDown;
    else if (code === "Space") {
      if (dropCrate(sortie)) audio.ringChime();
    } else if (code === "KeyP" || code === "Escape") {
      mode = mode === "paused" ? "flying" : "paused";
    } else if (code === "KeyR") startMission(missionIndex);
    else if (code === "KeyM") startMission(missionIndex); // quick restart alias
    else if (code === "WheelUp") plane.throttle = Math.min(1, plane.throttle + 0.06);
    else if (code === "WheelDown") plane.throttle = Math.max(0, plane.throttle - 0.06);
    else {
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].indexOf(code);
      if (digit >= 0) startMission(digit);
    }
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (mode !== "menu") return;
  for (const card of menuCards) {
    if (e.clientX >= card.x && e.clientX <= card.x + card.w &&
        e.clientY >= card.y && e.clientY <= card.y + card.h) {
      startMission(card.index);
      return;
    }
  }
});

// Menu backdrop: the aeroplane drifts over the home island on its own.
function menuBackdrop(dt, time) {
  const plane = sortie.plane;
  plane.heading += dt * 0.045;
  plane.roll = Math.sin(time * 0.4) * 0.22;
  plane.pitch = Math.sin(time * 0.3) * 0.04;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y = 270 + Math.sin(time * 0.35) * 26;
  if (Math.hypot(plane.x, plane.z) > 2600) {
    plane.x *= 0.4;
    plane.z = plane.z * 0.4 - 600;
  }
}

function emitParticles(dt) {
  const plane = sortie.plane;
  if (mode !== "flying") return;
  // Wingtip vapour in hard turns at speed.
  if (Math.abs(plane.roll) > 0.42 && plane.speed > 44 && Math.random() < 0.75) {
    for (const side of [-1, 1]) {
      const rx = Math.cos(plane.heading) * side * 11;
      const rz = -Math.sin(plane.heading) * side * 11;
      spawnParticle(plane.x + rx, plane.y + 1.5, plane.z + rz,
        -Math.sin(plane.heading) * 4, -0.6, -Math.cos(plane.heading) * 4,
        1.15, "rgba(250,248,244,A)", 2.6);
    }
  }
  // Spray and dust when running on a surface.
  if (plane.onGround && plane.speed > 14) {
    const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
    const wet = ground <= 0.5;
    spawnParticle(plane.x, plane.y - 1.6, plane.z,
      -Math.sin(plane.heading) * 7 + (Math.random() - 0.5) * 4, 2.6,
      -Math.cos(plane.heading) * 7 + (Math.random() - 0.5) * 4,
      0.8, wet ? "rgba(225,245,250,A)" : "rgba(214,190,150,A)", 2.2);
  }
  void dt;
}

let lastScore = 0;
function watchScore() {
  if (sortie.score > lastScore) {
    if (sortie.state === "complete") audio.completeChime();
    else audio.ringChime();
    lastScore = sortie.score;
  }
  if (sortie.state === "complete" || sortie.state === "crashed") {
    const id = MISSIONS[missionIndex].id;
    if (!bestScores[id] || sortie.score > bestScores[id]) {
      bestScores[id] = sortie.score;
      saveBest();
    }
  }
}

function panel(x, y, w, h, alpha = 0.72) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = `rgba(9,20,32,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,196,110,0.45)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawMenu(time) {
  // Title block, top left over the live coast.
  panel(36, 36, 470, 196, 0.66);
  ctx.textAlign = "left";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillStyle = "#7fe3f0";
  ctx.fillText("EMBER COAST AIR MAIL", 60, 72);
  ctx.font = "900 58px Georgia, 'Times New Roman', serif";
  ctx.fillStyle = "#fdf6e3";
  ctx.fillText("Gale Courier", 58, 130);
  ctx.font = "500 16.5px system-ui, sans-serif";
  ctx.fillStyle = "rgba(230,242,250,0.92)";
  ctx.fillText("One seaplane, four contracts, and the evening tide.", 60, 160);
  ctx.fillText("Pick a contract — keys 1–5 or click a card.", 60, 186);
  ctx.fillStyle = "#ffc46e";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Arrows / mouse fly · W/S throttle · C cockpit · F flaps · G gear", 60, 212);

  // Mission cards along the bottom.
  menuCards = [];
  const cardW = Math.min(252, (W - 72 - 4 * 14) / 5);
  const cardH = 148;
  const y = H - cardH - 30;
  MISSIONS.forEach((mission, i) => {
    const x = 36 + i * (cardW + 14);
    menuCards.push({ x, y, w: cardW, h: cardH, index: i });
    panel(x, y, cardW, cardH, i === missionIndex ? 0.84 : 0.68);
    ctx.fillStyle = "#ffc46e";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(`CONTRACT ${i + 1}`, x + 16, y + 28);
    ctx.fillStyle = "#fdf6e3";
    ctx.font = "800 19px system-ui, sans-serif";
    ctx.fillText(mission.name.replace(/^\d+ · /, ""), x + 16, y + 56);
    ctx.font = "500 13px system-ui, sans-serif";
    ctx.fillStyle = "rgba(226,240,248,0.92)";
    wrapText(mission.brief, x + 16, y + 80, cardW - 32, 17, 3);
    const best = bestScores[mission.id];
    ctx.fillStyle = "#8fe388";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.fillText(best ? `Best score ${best}` : "Not flown yet", x + 16, y + cardH - 14);
  });
  void time;
}

function wrapText(str, x, y, maxWidth, lineHeight, maxLines) {
  const words = str.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawEndCard() {
  if (sortie.state !== "complete" && sortie.state !== "crashed") return;
  const w = 460, h = 168, x = W / 2 - w / 2, y = H * 0.30;
  panel(x, y, w, h, 0.85);
  ctx.textAlign = "center";
  ctx.font = "900 34px Georgia, serif";
  ctx.fillStyle = sortie.state === "complete" ? "#8fe388" : "#ff8a75";
  ctx.fillText(sortie.state === "complete" ? "Contract complete" : "Sortie over", W / 2, y + 52);
  ctx.font = "600 17px system-ui, sans-serif";
  ctx.fillStyle = "#eaf4fb";
  const mins = Math.floor(sortie.time / 60), secs = Math.floor(sortie.time % 60);
  ctx.fillText(`Score ${sortie.score} · Time ${mins}:${String(secs).padStart(2, "0")} · Fuel ${Math.round(sortie.plane.fuel)}%`, W / 2, y + 88);
  if (sortie.touchdown) {
    ctx.fillText(`Touchdown ${sortie.touchdown.sink.toFixed(1)} m/s sink, ${Math.round(sortie.touchdown.centre)} m off centreline`, W / 2, y + 116);
  }
  ctx.fillStyle = "#ffc46e";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText("R fly it again · 1–5 next contract", W / 2, y + h - 22);
}

function drawPaused() {
  panel(W / 2 - 210, H * 0.36, 420, 150, 0.85);
  ctx.textAlign = "center";
  ctx.font = "900 36px Georgia, serif";
  ctx.fillStyle = "#fdf6e3";
  ctx.fillText("Paused", W / 2, H * 0.36 + 58);
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = "rgba(230,242,250,0.92)";
  ctx.fillText("P resume · R restart · 1–5 change contract", W / 2, H * 0.36 + 94);
  ctx.fillText("Arrows fly · W/S throttle · Q/E rudder · Space drop crate", W / 2, H * 0.36 + 120);
}

let last = performance.now();
let elapsed = shot ? 42 : 0; // a lively sky from the first screenshot frame
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  handleEvents();

  if (mode === "menu") menuBackdrop(dt, elapsed);
  else if (mode === "flying" && !shot) {
    const axes = input.poll(dt);
    // Two half-steps keep ground contact stable at low frame rates.
    stepFlight(sortie, axes, dt / 2);
    stepFlight(sortie, axes, dt / 2);
    emitParticles(dt);
    watchScore();
  }
  audio.update(sortie.plane, mode === "flying" && sortie.state !== "crashed");

  const cam = makeCamera(sortie.plane, cameraMode, W, H);
  drawScene(ctx, cam, sortie, elapsed, mode === "paused" ? 0 : dt);
  if (cameraMode === "chase") {
    const planeSize = Math.min(W, H) * 0.40;
    drawChasePlane(ctx, W / 2, H * 0.63, planeSize, sortie.plane, elapsed);
  } else {
    drawCockpit(ctx, W, H, sortie.plane, elapsed);
  }
  if (mode === "menu") drawMenu(elapsed);
  else {
    drawHud(ctx, cam, sortie, MISSIONS[missionIndex], elapsed);
    if (mode === "paused") drawPaused();
    else drawEndCard();
  }
}
requestAnimationFrame(frame);
