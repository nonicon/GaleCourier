// The courier seaplane herself: a high-wing floatplane drawn as layered vector
// shapes for the chase view, plus a lit cockpit for the pilot's seat. Ember
// orange over cream, teal cheatline — built to read at screenshot size.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function shape(ctx, pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

// Chase view: the aeroplane from behind and slightly above, banking with roll.
export function drawChasePlane(ctx, cx, cy, size, plane, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  const s = size / 100; // design space is 200 wide, wingtip to wingtip
  ctx.scale(s, s);

  // Floats and struts first, so the fuselage sits over them.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#5d6a72";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(side * 8, 14); ctx.lineTo(side * 21, 34);
    ctx.moveTo(side * 3, 20); ctx.lineTo(side * 21, 34);
    ctx.stroke();
    // Float body with a stepped planing bottom, seen from behind-above.
    shape(ctx, [
      [side * 12, 36], [side * 32, 36], [side * 37, 42],
      [side * 30, 48], [side * 14, 48], [side * 10, 42],
    ], "#e8e2d2", "#8b93a0");
    shape(ctx, [[side * 12, 36], [side * 32, 36], [side * 34, 40], [side * 13, 40]], "#d95f33");
  }

  // Tailplane low at the rear, nearest the camera, tips in ember orange.
  shape(ctx, [[-40, 22], [40, 22], [33, 31], [-33, 31]], "#f0e6ce", "#8b93a0");
  shape(ctx, [[-40, 22], [-24, 22], [-27, 31], [-33, 31]], "#d95f33");
  shape(ctx, [[40, 22], [24, 22], [27, 31], [33, 31]], "#d95f33");

  // Fuselage: tapered body with a teal cheatline and cargo door outline.
  const body = ctx.createLinearGradient(0, -26, 0, 30);
  body.addColorStop(0, "#fdf6e3");
  body.addColorStop(0.55, "#f3e7cd");
  body.addColorStop(1, "#cdbb98");
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.bezierCurveTo(14, -32, 17, -10, 15, 10);
  ctx.bezierCurveTo(13, 24, 7, 30, 0, 30);
  ctx.bezierCurveTo(-7, 30, -13, 24, -15, 10);
  ctx.bezierCurveTo(-17, -10, -14, -32, 0, -34);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = "#8b93a0";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  shape(ctx, [[-15, 4], [15, 4], [14, 10], [-14, 10]], "#1f7a7d");
  ctx.strokeStyle = "rgba(90,100,110,0.55)";
  ctx.strokeRect(-9, 12, 18, 13);

  // Vertical fin at the rear, in front of the cabin from this angle,
  // carrying the courier gull mark.
  shape(ctx, [[-3.5, 26], [3.5, 26], [3, -8], [0, -15], [-3, -8]], "#d95f33", "#9c3f1e");
  ctx.beginPath();
  ctx.arc(0, 4, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = "#fdf6e3";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-3.2, 4);
  ctx.quadraticCurveTo(0, 0, 3.2, 4);
  ctx.strokeStyle = "#1f7a7d";
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // Main wing across the top, slight dihedral, orange tips, aileron lines.
  const flapDrop = plane.flaps ? 5 : 0;
  shape(ctx, [
    [-88, -18], [-22, -26], [22, -26], [88, -18],
    [88, -9 + flapDrop], [22, -15], [-22, -15], [-88, -9 + flapDrop],
  ], "#f6ecd4", "#8b93a0");
  shape(ctx, [[-88, -18], [-66, -20.7], [-66, -11.5], [-88, -9 + flapDrop]], "#d95f33");
  shape(ctx, [[88, -18], [66, -20.7], [66, -11.5], [88, -9 + flapDrop]], "#d95f33");
  ctx.strokeStyle = "rgba(90,100,110,0.5)";
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 32, -22.8); ctx.lineTo(side * 32, -13.8);
    ctx.moveTo(side * 56, -20.4); ctx.lineTo(side * 56, -11.6);
    ctx.stroke();
    // Wing struts down to the fuselage.
    ctx.strokeStyle = "#5d6a72";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(side * 46, -15); ctx.lineTo(side * 10, 16);
    ctx.stroke();
  }
  // Navigation lights: port red, starboard green, strobe white.
  const strobe = (time * 1.4) % 1 < 0.07;
  for (const [x, colour] of [[-87, "#ff4b3e"], [87, "#37e08b"]]) {
    ctx.beginPath();
    ctx.arc(x, -13.5, strobe ? 4.2 : 2.9, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = strobe ? 16 : 7;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Propeller arc at the far nose, blurred by throttle.
  ctx.beginPath();
  ctx.ellipse(0, -34, 26, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(32,38,44,${0.10 + plane.throttle * 0.16})`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -34, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = "#d95f33";
  ctx.fill();

  // Cabin glass with a sky reflection streak.
  ctx.beginPath();
  ctx.moveTo(-10.5, -25);
  ctx.quadraticCurveTo(0, -30, 10.5, -25);
  ctx.lineTo(9.5, -15);
  ctx.quadraticCurveTo(0, -17.5, -9.5, -15);
  ctx.closePath();
  const glass = ctx.createLinearGradient(0, -30, 0, -12);
  glass.addColorStop(0, "#bfe6f2");
  glass.addColorStop(1, "#2c5f7c");
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = "#40505c";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -26); ctx.lineTo(-2, -15);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.restore();
}

// Cockpit view: glareshield, lit round instruments, yoke, and the nose ahead.
export function drawCockpit(ctx, w, h, plane, time) {
  const horizonY = h * 0.98;
  // Windshield pillars.
  ctx.fillStyle = "#22303c";
  shape(ctx, [[0, 0], [w * 0.045, 0], [w * 0.10, horizonY], [0, horizonY]], "#22303c");
  shape(ctx, [[w, 0], [w * 0.955, 0], [w * 0.90, horizonY], [w, horizonY]], "#22303c");
  shape(ctx, [[w * 0.045, 0], [w * 0.955, 0], [w * 0.94, h * 0.045], [w * 0.06, h * 0.045]], "#22303c");
  ctx.fillStyle = "#31424f";
  ctx.fillRect(w * 0.47, 0, w * 0.06, h * 0.05); // compass housing

  // Engine cowling and spinner ahead, propeller arc blurred by speed.
  const noseY = h * 0.74;
  const cowl = ctx.createLinearGradient(0, noseY, 0, h);
  cowl.addColorStop(0, "#e06a38");
  cowl.addColorStop(1, "#9c3f1e");
  ctx.beginPath();
  ctx.moveTo(w * 0.40, h);
  ctx.quadraticCurveTo(w * 0.42, noseY, w * 0.5, noseY - h * 0.012);
  ctx.quadraticCurveTo(w * 0.58, noseY, w * 0.60, h);
  ctx.closePath();
  ctx.fillStyle = cowl;
  ctx.fill();
  const blur = clamp(plane.throttle, 0.08, 1);
  ctx.beginPath();
  ctx.ellipse(w / 2, noseY, w * 0.055, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(30,34,40,${0.10 + blur * 0.13})`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w / 2, noseY, h * 0.016, 0, Math.PI * 2);
  ctx.fillStyle = "#e8e2d2";
  ctx.fill();

  // Instrument panel: a dark slab with six lit gauges and a radio stack.
  const panelY = h * 0.765;
  const panel = ctx.createLinearGradient(0, panelY, 0, h);
  panel.addColorStop(0, "#2b3947");
  panel.addColorStop(1, "#141e28");
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(w * 0.10, h);
  ctx.lineTo(w * 0.13, panelY + h * 0.02);
  ctx.quadraticCurveTo(w / 2, panelY - h * 0.035, w * 0.87, panelY + h * 0.02);
  ctx.lineTo(w * 0.90, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,196,110,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const gaugeR = h * 0.052;
  const gauges = [
    { x: 0.30, label: "KTS", value: clamp(plane.speed * 1.94 / 220, 0, 1) },
    { x: 0.40, label: "ALT", value: clamp(plane.y / 900, 0, 1) },
    { x: 0.60, label: "RPM", value: plane.throttle },
    { x: 0.70, label: "FUEL", value: plane.fuel / 100 },
  ];
  for (const g of gauges) drawGauge(ctx, w * g.x, panelY + h * 0.085, gaugeR, g.label, g.value);
  drawAttitudeBall(ctx, w * 0.5, panelY + h * 0.085, gaugeR * 1.12, plane);

  // Annunciator lamps: stall, gear, flaps, fuel.
  const lamps = [
    { label: "STALL", on: plane.stalled, colour: "#ff5347" },
    { label: "GEAR", on: plane.gearDown, colour: "#37e08b" },
    { label: "FLAP", on: plane.flaps, colour: "#ffc46e" },
    { label: "FUEL", on: plane.fuel < 18, colour: "#ff9f43" },
  ];
  ctx.font = `600 ${Math.round(h * 0.014)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  lamps.forEach((lamp, i) => {
    const x = w * (0.435 + i * 0.043);
    const y = panelY + h * 0.165;
    ctx.fillStyle = lamp.on ? lamp.colour : "rgba(90,105,120,0.5)";
    if (lamp.on) { ctx.shadowColor = lamp.colour; ctx.shadowBlur = 10; }
    ctx.beginPath();
    ctx.roundRect(x - w * 0.019, y - h * 0.013, w * 0.038, h * 0.026, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = lamp.on ? "#14202c" : "rgba(200,215,228,0.7)";
    ctx.fillText(lamp.label, x, y + h * 0.005);
  });

  // Yoke, turning with roll input.
  ctx.save();
  ctx.translate(w * 0.5, h * 1.02);
  ctx.rotate(plane.roll * 0.55);
  ctx.strokeStyle = "#10181f";
  ctx.lineWidth = h * 0.02;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.11);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -h * 0.13, w * 0.055, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  ctx.restore();
  void time;
}

function drawGauge(ctx, x, y, r, label, value) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#0d151d";
  ctx.fill();
  ctx.strokeStyle = "#8fa3b5";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.strokeStyle = i > 8 ? "#ff7a5c" : "#d7e5ef";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(value, 0, 1) * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needle) * r * 0.8, y + Math.sin(needle) * r * 0.8);
  ctx.strokeStyle = "#ffc46e";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "#d7e5ef";
  ctx.fill();
  ctx.font = `600 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#a9bfd1";
  ctx.fillText(label, x, y + r * 0.62);
}

function drawAttitudeBall(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchOffset = clamp(plane.pitch, -0.6, 0.6) * r * 1.1;
  ctx.fillStyle = "#4d94c9";
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchOffset, r * 3, r * 1.5);
  ctx.fillStyle = "#8a5a34";
  ctx.fillRect(-r * 1.5, pitchOffset, r * 3, r * 1.5);
  ctx.strokeStyle = "#fdf6e3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitchOffset); ctx.lineTo(r, pitchOffset);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#8fa3b5";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = "#ffc46e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y);
  ctx.moveTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc46e";
  ctx.fill();
}
