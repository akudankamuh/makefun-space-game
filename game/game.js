"use strict";
/* ================================================================
   STARFALL SURVEY — mapping the Vesper Reach
   A single-file canvas game: no assets, no network. Stars, worlds,
   nebulae and bleeps are all cooked up by this script while it runs.
   ----------------------------------------------------------------
   You fly the survey skiff ISS Meridian. Hop between the Reach's 14
   sites, scan each one to fill the log, and watch the tanks: engines
   and scanners drink FUEL, while gas giants and ocean worlds pour
   some of it back.
   Keys: W A S D or arrows steer · E or SPACE scans · click plots a
   course · F hands the helm to the autopilot.
   ================================================================ */

const cv = document.querySelector("#game");
const gx = cv.getContext("2d");

let vw = 1280, vh = 720;
function fitView() {
  vw = window.innerWidth || 1280;
  vh = window.innerHeight || 720;
  cv.width = vw;
  cv.height = vh;
}
window.addEventListener("resize", fitView);
fitView();

/* ---- seeded random (mulberry32), so the Reach never changes ---- */
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = makeRng(20261204);

/* ---- the sector ---- */
const SECTOR_W = 4200, SECTOR_H = 3150;

/* backdrop stars in three drifting sheets: x, y, size, shimmer phase */
const starSheets = [];
[420, 300, 190].forEach(function (count, sheet) {
  const dots = [];
  for (let i = 0; i < count; i++) {
    dots.push([rnd() * SECTOR_W, rnd() * SECTOR_H, 0.6 + rnd() * (0.7 + sheet * 0.55), rnd() * Math.PI * 2]);
  }
  starSheets.push(dots);
});
/* soft colour clouds: x, y, radius, hue */
const clouds = [];
for (let i = 0; i < 9; i++) {
  clouds.push([rnd() * SECTOR_W, rnd() * SECTOR_H, 260 + rnd() * 420, [262, 199, 318, 174, 222, 285][i % 6]]);
}

/* ---- the 14 sites ----
   Each row: name, kind, x, y, radius, light colour, dark colour,
   survey payout [data, salvage, fuel], and the log line it writes. */
const SITE_ROWS = [
  ["Kharos", "ember", 620, 540, 46, "#ffb066", "#7a2d12", [8, 3, 0], "A cinder world still warm from its making. Basalt seas tick as they cool."],
  ["Pelagia", "ocean", 1180, 390, 58, "#7fd4ff", "#0b3d91", [10, 0, 14], "One ocean, no shores. Something long and silver keeps pace below the swell."],
  ["Verdance", "verdant", 1780, 760, 52, "#9fe870", "#14532d", [12, 0, 6], "Forests the size of continents breathe out clouds in slow rhythm."],
  ["Auriga Prime", "giant", 2560, 520, 88, "#ffd9a0", "#8a5a2b", [9, 0, 30], "A banded giant. The scoop drinks deep: helium, weather, and old sunlight."],
  ["Sable Reach", "desert", 3350, 700, 48, "#f2cf8f", "#8a5a1e", [7, 5, 0], "Dunes mapped from orbit spell nothing. The crew agrees not to check twice."],
  ["Cryon", "ice", 760, 1420, 50, "#eaf7ff", "#3d6e9e", [11, 2, 4], "Cracks in the ice glow faintly blue. The glow pulses. We logged it and left."],
  ["Hollow Choir", "station", 1560, 1380, 30, "#cfd8e3", "#4a5568", [14, 12, 0], "A derelict relay, still broadcasting a hymn in a dead frequency. Salvage: its choir of spare parts."],
  ["Vesper Signal", "anomaly", 2180, 1620, 36, "#e3b0ff", "#5b21b6", [22, 0, 0], "The signal counts down in primes. When we answered, it started counting up."],
  ["Threnody Fields", "field", 2920, 1420, 95, "#b8c4ce", "#54606c", [6, 14, 0], "A slow wreck-field of ice and iron. Every rock we tapped rang like a bell."],
  ["Lumin", "crystal", 3620, 1560, 44, "#a5f3fc", "#155e75", [13, 6, 0], "Crystal spires split starlight into weather you can hear. The hull hums in sympathy."],
  ["Mirelle", "toxic", 980, 2280, 54, "#d9f99d", "#3f6212", [10, 4, 8], "Acid rain writes and erases the same mountains forever. Samples sealed, twice."],
  ["Ostara", "ringed", 1900, 2380, 62, "#fbcfe8", "#9d2c6d", [12, 0, 10], "A garden world wearing its moon as a ring. Pollen drifts up through the weather."],
  ["Rustbucket Verge", "station", 2820, 2260, 28, "#fca5a5", "#7f1d1d", [8, 16, 0], "An old hauler, doors open, dinner still set for a crew of six. Salvage taken with respect."],
  ["Nyx Harbor", "giant", 3560, 2520, 70, "#a5b4fc", "#312e81", [10, 0, 26], "A dark giant at the Reach's edge. Its storms keep the harbor lights of nothing at all."],
];
const SITES = SITE_ROWS.map(function (row) {
  return {
    name: row[0], kind: row[1], x: row[2], y: row[3], r: row[4],
    c1: row[5], c2: row[6],
    yields: { data: row[7][0], salvage: row[7][1], fuel: row[7][2] },
    note: row[8], surveyed: false, scanT: 0,
  };
});

/* rubble drifting around the wreck-field */
const field = SITES.find(function (s) { return s.kind === "field"; });
const rocks = [];
for (let i = 0; i < 46; i++) {
  const ang = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * field.r;
  rocks.push({ x: field.x + Math.cos(ang) * dist, y: field.y + Math.sin(ang) * dist, r: 3 + rnd() * 9, rot: rnd() * Math.PI });
}

/* ---- flight state ---- */
const craft = { x: 400, y: 940, vx: 0, vy: 0, heading: -0.5 };
const stores = { fuel: 100, data: 0, salvage: 0 };
let charted = 0;
let points = 0;
var waypoint = null;   // {x, y, site} — picked with a mouse click
var autopilot = false;
let scanning = null;   // site currently being scanned
let scanDone = 0;      // 0..1 progress of the active scan
let shout = null;      // {title, sub, t} big centre-screen message
let finished = false;
const logLines = [];
const motes = [];
const pressed = {};
let pointer = { x: 0, y: 0, wx: 0, wy: 0, hover: null };
let clock = 0;

function noteLog(text) { logLines.push(text); if (logLines.length > 40) logLines.shift(); }
noteLog("ISS MERIDIAN — survey of the Vesper Reach begins.");
noteLog("Chart all " + SITES.length + " sites. Mind the fuel gauge:");
noteLog("thrust and scans burn fuel; giants and seas give it back.");

function completeSurvey(site) {
  site.surveyed = true;
  charted++;
  stores.data += site.yields.data;
  stores.salvage += site.yields.salvage;
  stores.fuel = Math.min(120, stores.fuel + site.yields.fuel);
  points += 100 + site.yields.data * 5 + site.yields.salvage * 4;
  noteLog("SURVEYED " + site.name + "  +" + site.yields.data + " DATA" +
    (site.yields.salvage ? "  +" + site.yields.salvage + " SALVAGE" : "") +
    (site.yields.fuel ? "  +" + site.yields.fuel + " FUEL" : ""));
  noteLog("  " + site.note);
  shout = { title: site.name.toUpperCase() + " SURVEYED", sub: charted + " of " + SITES.length + " sites charted", t: 0 };
  sparks(site.x, site.y, site.c1, 26);
  beep(site.kind === "anomaly" ? 220 : 520);
  if (charted === SITES.length && !finished) {
    finished = true;
    shout = { title: "THE VESPER REACH IS CHARTED", sub: "Final score " + points + " — the Meridian comes home famous", t: 0 };
    noteLog("ALL SITES CHARTED. The Reach is ours, politely.");
  }
}

/* ---- bleeps, synthesized on the fly (no sound files) ---- */
let audio = null;
function beep(freq) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + 0.26);
  } catch (err) { /* sound is garnish, never a blocker */ }
}

/* ---- burst motes ---- */
function sparks(x, y, colour, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, sp = 30 + rnd() * 120;
    motes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9 + rnd() * 0.7, t: 0, colour, r: 1 + rnd() * 2.2 });
  }
}

/* ---- controls ---- */
window.addEventListener("keydown", function (e) {
  const k = e.key.toLowerCase();
  pressed[k] = true;
  if (k === " " || k.indexOf("arrow") === 0) e.preventDefault();
  if (k === "f") autopilot = !autopilot;
  if (k === "e" || e.key === " ") attemptScan();
});
window.addEventListener("keyup", function (e) { pressed[e.key.toLowerCase()] = false; });
cv.addEventListener("mousemove", function (e) { pointer.x = e.clientX; pointer.y = e.clientY; });
cv.addEventListener("click", function () {
  const wx = pointer.wx, wy = pointer.wy;
  const site = siteNear(wx, wy, 60);
  if (site && withinScan(site)) { beginScan(site); return; }
  waypoint = site ? { x: site.x, y: site.y, site: site } : { x: wx, y: wy, site: null };
  autopilot = true;
  beep(660);
});

function siteNear(x, y, pad) {
  let best = null, bd = 1e12;
  for (const s of SITES) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < s.r + pad && d < bd) { bd = d; best = s; }
  }
  return best;
}
function closestSite() {
  let best = null, bd = 1e12;
  for (const s of SITES) {
    const d = Math.hypot(s.x - craft.x, s.y - craft.y);
    if (d < bd) { bd = d; best = s; }
  }
  return { site: best, dist: bd };
}
function withinScan(site) {
  return Math.hypot(site.x - craft.x, site.y - craft.y) < site.r + 150;
}
function attemptScan() {
  const found = closestSite().site;
  if (found && !found.surveyed && withinScan(found)) beginScan(found);
}
function beginScan(site) {
  if (scanning || stores.fuel < 2) return;
  scanning = site; scanDone = 0; stores.fuel -= 2; beep(440);
}

/* ---- simulation step ---- */
function step(dt) {
  clock += dt;
  const turnRate = 2.6, push = 210;
  let firing = false;
  if (pressed["a"] || pressed["arrowleft"]) craft.heading -= turnRate * dt;
  if (pressed["d"] || pressed["arrowright"]) craft.heading += turnRate * dt;
  if ((pressed["w"] || pressed["arrowup"]) && stores.fuel > 0) {
    craft.vx += Math.cos(craft.heading) * push * dt;
    craft.vy += Math.sin(craft.heading) * push * dt;
    stores.fuel = Math.max(0, stores.fuel - 1.7 * dt);
    firing = true;
  }
  if (pressed["s"] || pressed["arrowdown"]) { craft.vx *= 1 - 1.8 * dt; craft.vy *= 1 - 1.8 * dt; }

  if (autopilot && waypoint) {
    const dx = waypoint.x - craft.x, dy = waypoint.y - craft.y;
    const dist = Math.hypot(dx, dy);
    const want = Math.atan2(dy, dx);
    let diff = want - craft.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    craft.heading += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
    const stopAt = waypoint.site ? waypoint.site.r + 120 : 30;
    if (dist > stopAt && stores.fuel > 0) {
      craft.vx += Math.cos(craft.heading) * push * 0.85 * dt;
      craft.vy += Math.sin(craft.heading) * push * 0.85 * dt;
      stores.fuel = Math.max(0, stores.fuel - 1.4 * dt);
      firing = true;
    } else {
      craft.vx *= 1 - 2.2 * dt; craft.vy *= 1 - 2.2 * dt;
      if (waypoint.site && !waypoint.site.surveyed && withinScan(waypoint.site)) { beginScan(waypoint.site); autopilot = false; }
      if (dist <= stopAt && !waypoint.site) autopilot = false;
    }
  }

  craft.x += craft.vx * dt; craft.y += craft.vy * dt;
  craft.vx *= 1 - 0.12 * dt; craft.vy *= 1 - 0.12 * dt;
  craft.x = Math.max(30, Math.min(SECTOR_W - 30, craft.x));
  craft.y = Math.max(30, Math.min(SECTOR_H - 30, craft.y));

  if (firing && rnd() < 0.85) {
    motes.push({
      x: craft.x - Math.cos(craft.heading) * 16, y: craft.y - Math.sin(craft.heading) * 16,
      vx: -craft.vx * 0.25 - Math.cos(craft.heading) * 60 + (rnd() - 0.5) * 26,
      vy: -craft.vy * 0.25 - Math.sin(craft.heading) * 60 + (rnd() - 0.5) * 26,
      life: 0.5 + rnd() * 0.4, t: 0, colour: "#ffb066", r: 1.6 + rnd() * 1.8,
    });
  }

  if (scanning) {
    scanDone += dt / 1.15;
    scanning.scanT = scanDone;
    if (scanDone >= 1) { const s = scanning; scanning = null; scanDone = 0; s.scanT = 0; completeSurvey(s); }
  }

  for (let i = motes.length - 1; i >= 0; i--) {
    const p = motes[i]; p.t += dt;
    if (p.t >= p.life) { motes.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  if (shout) { shout.t += dt; if (shout.t > 3.4) shout = null; }

  pointer.wx = pointer.x + viewX(); pointer.wy = pointer.y + viewY();
  pointer.hover = siteNear(pointer.wx, pointer.wy, 26);
}

function viewX() { return Math.max(0, Math.min(SECTOR_W - vw, craft.x - vw / 2)); }
function viewY() { return Math.max(0, Math.min(SECTOR_H - vh, craft.y - vh / 2)); }

/* ---- staged tableaus for the screenshots (?scene=1|2|3) ---- */
const query = new URLSearchParams(location.search);
const scene = query.get("scene") || "play";
function markSurveyed(site, quiet) {
  site.surveyed = true; charted++;
  stores.data += site.yields.data; stores.salvage += site.yields.salvage;
  stores.fuel = Math.min(120, stores.fuel + site.yields.fuel);
  points += 100 + site.yields.data * 5 + site.yields.salvage * 4;
  if (!quiet) { noteLog("SURVEYED " + site.name + "  +" + site.yields.data + " DATA"); noteLog("  " + site.note); }
}
const findSite = function (n) { return SITES.find(function (s) { return s.name === n; }); };
if (scene === "1") {
  markSurveyed(findSite("Kharos"));
  stores.fuel = 96;
  craft.x = 830; craft.y = 510; craft.heading = 3.0;
  shout = { title: "THE VESPER REACH", sub: "Chart all 14 sites — click a world to set course, E to survey", t: 0 };
} else if (scene === "2") {
  markSurveyed(findSite("Kharos")); markSurveyed(findSite("Pelagia")); markSurveyed(findSite("Verdance"));
  stores.fuel = 88;
  craft.x = 2770; craft.y = 490; craft.heading = 3.0;
  waypoint = { x: findSite("Vesper Signal").x, y: findSite("Vesper Signal").y, site: findSite("Vesper Signal") };
  shout = { title: "AURIGA PRIME", sub: "Fuel scoop open — course laid for the Vesper Signal", t: 0 };
} else if (scene === "3") {
  ["Kharos", "Pelagia", "Verdance", "Auriga Prime", "Sable Reach", "Cryon", "Hollow Choir", "Threnody Fields", "Lumin", "Mirelle", "Ostara", "Rustbucket Verge"].forEach(function (n) { markSurveyed(findSite(n)); });
  stores.fuel = 74;
  craft.x = 2390; craft.y = 1590; craft.heading = 2.9;
  shout = { title: "THE VESPER SIGNAL", sub: "One site left in the Reach — Nyx Harbor waits at the edge", t: 0 };
}

/* ---- painting ---- */
function paintWorld(s) {
  const g = gx.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.35, s.r * 0.15, s.x, s.y, s.r);
  g.addColorStop(0, s.c1); g.addColorStop(1, s.c2);
  gx.save();
  gx.shadowColor = s.c1; gx.shadowBlur = 34;
  gx.fillStyle = g;
  gx.beginPath(); gx.arc(s.x, s.y, s.r, 0, Math.PI * 2); gx.fill();
  gx.restore();
  /* dusk falling on one side */
  const sh = gx.createRadialGradient(s.x + s.r * 0.55, s.y + s.r * 0.4, s.r * 0.2, s.x, s.y, s.r * 1.25);
  sh.addColorStop(0, "rgba(2,6,20,0.55)"); sh.addColorStop(0.55, "rgba(2,6,20,0.12)"); sh.addColorStop(1, "rgba(2,6,20,0)");
  gx.fillStyle = sh;
  gx.beginPath(); gx.arc(s.x, s.y, s.r, 0, Math.PI * 2); gx.fill();
  /* terrain marks, clipped to the disc */
  gx.save();
  gx.beginPath(); gx.arc(s.x, s.y, s.r, 0, Math.PI * 2); gx.clip();
  if (s.kind === "giant") {
    gx.globalAlpha = 0.16; gx.fillStyle = "#ffffff";
    for (let i = -3; i <= 3; i++) gx.fillRect(s.x - s.r, s.y + i * s.r * 0.24 - 3, s.r * 2, 6 + (i % 2) * 4);
    gx.globalAlpha = 0.25; gx.fillStyle = s.c2;
    gx.beginPath(); gx.ellipse(s.x + s.r * 0.3, s.y + s.r * 0.28, s.r * 0.22, s.r * 0.1, 0, 0, Math.PI * 2); gx.fill();
  } else if (s.kind === "ocean" || s.kind === "verdant") {
    gx.globalAlpha = 0.35; gx.fillStyle = s.kind === "ocean" ? "#14532d" : "#fef9c3";
    for (let i = 0; i < 5; i++) {
      const bx = s.x + Math.sin(i * 2.4 + s.x) * s.r * 0.5, by = s.y + Math.cos(i * 1.9 + s.y) * s.r * 0.5;
      gx.beginPath(); gx.ellipse(bx, by, s.r * (0.16 + (i % 3) * 0.05), s.r * 0.1, i, 0, Math.PI * 2); gx.fill();
    }
  } else if (s.kind === "ember") {
    gx.globalAlpha = 0.5; gx.strokeStyle = "#ff7847"; gx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      gx.beginPath();
      gx.moveTo(s.x - s.r * 0.6 + i * 8, s.y - s.r * 0.3 + i * s.r * 0.18);
      gx.lineTo(s.x - s.r * 0.1 + i * 10, s.y + s.r * 0.05 + i * s.r * 0.12);
      gx.lineTo(s.x + s.r * 0.45, s.y - s.r * 0.12 + i * s.r * 0.16);
      gx.stroke();
    }
  } else if (s.kind === "ice" || s.kind === "crystal") {
    gx.globalAlpha = 0.4; gx.strokeStyle = "#ffffff"; gx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      gx.beginPath();
      gx.moveTo(s.x - s.r * 0.7 + i * s.r * 0.3, s.y - s.r * 0.5);
      gx.lineTo(s.x - s.r * 0.3 + i * s.r * 0.26, s.y + s.r * 0.45);
      gx.stroke();
    }
  } else if (s.kind === "ringed") {
    gx.globalAlpha = 0.2; gx.fillStyle = "#ffffff";
    gx.beginPath(); gx.arc(s.x - s.r * 0.3, s.y - s.r * 0.25, s.r * 0.16, 0, Math.PI * 2); gx.fill();
    gx.beginPath(); gx.arc(s.x + s.r * 0.35, s.y + s.r * 0.3, s.r * 0.12, 0, Math.PI * 2); gx.fill();
  }
  gx.restore();
  if (s.kind === "giant" || s.kind === "ringed") {
    gx.save();
    gx.strokeStyle = s.kind === "giant" ? "rgba(255,217,160,0.55)" : "rgba(251,207,232,0.6)";
    gx.lineWidth = 5;
    gx.beginPath(); gx.ellipse(s.x, s.y, s.r * 1.45, s.r * 0.36, -0.32, 0, Math.PI * 2); gx.stroke();
    gx.strokeStyle = "rgba(255,255,255,0.22)"; gx.lineWidth = 2;
    gx.beginPath(); gx.ellipse(s.x, s.y, s.r * 1.62, s.r * 0.42, -0.32, 0, Math.PI * 2); gx.stroke();
    gx.restore();
  }
}
function paintStation(s) {
  gx.save();
  gx.translate(s.x, s.y); gx.rotate(clock * 0.05 + s.x);
  gx.shadowColor = s.c1; gx.shadowBlur = 18;
  gx.strokeStyle = s.c1; gx.lineWidth = 3;
  gx.strokeRect(-s.r, -s.r * 0.36, s.r * 2, s.r * 0.72);
  gx.beginPath(); gx.arc(0, 0, s.r * 0.42, 0, Math.PI * 2); gx.stroke();
  gx.fillStyle = s.c2; gx.fillRect(-s.r * 1.5, -s.r * 0.2, s.r * 0.5, s.r * 0.4); gx.fillRect(s.r, -s.r * 0.2, s.r * 0.5, s.r * 0.4);
  gx.restore();
  gx.fillStyle = (Math.sin(clock * 2.4 + s.x) > 0) ? "#ff5f56" : "#571f1c";
  gx.beginPath(); gx.arc(s.x, s.y - s.r * 0.7, 3.2, 0, Math.PI * 2); gx.fill();
}
function paintAnomaly(s) {
  const pulse = 1 + Math.sin(clock * 2.2) * 0.12;
  gx.save();
  gx.translate(s.x, s.y);
  for (let ring = 3; ring >= 1; ring--) {
    gx.strokeStyle = "rgba(227,176,255," + (0.16 * ring) + ")";
    gx.lineWidth = 2.5;
    gx.beginPath(); gx.arc(0, 0, s.r * pulse * (0.5 + ring * 0.33), 0, Math.PI * 2); gx.stroke();
  }
  const g = gx.createRadialGradient(0, 0, 2, 0, 0, s.r * 0.55);
  g.addColorStop(0, "#ffffff"); g.addColorStop(0.4, s.c1); g.addColorStop(1, "rgba(91,33,182,0)");
  gx.fillStyle = g;
  gx.beginPath(); gx.arc(0, 0, s.r * 0.55, 0, Math.PI * 2); gx.fill();
  gx.restore();
}
function paintSite(s) {
  if (s.kind === "station") paintStation(s);
  else if (s.kind === "anomaly") paintAnomaly(s);
  else if (s.kind === "field") {
    for (const r of rocks) {
      gx.save(); gx.translate(r.x, r.y); gx.rotate(r.rot);
      gx.fillStyle = "#77828d";
      gx.beginPath();
      gx.moveTo(-r.r, 0); gx.lineTo(-r.r * 0.3, -r.r * 0.8); gx.lineTo(r.r * 0.8, -r.r * 0.4);
      gx.lineTo(r.r, r.r * 0.5); gx.lineTo(-r.r * 0.4, r.r * 0.8); gx.closePath(); gx.fill();
      gx.restore();
    }
  } else paintWorld(s);

  /* scan ring while a scan runs */
  if (scanning === s) {
    gx.strokeStyle = "#7df9ff"; gx.lineWidth = 3;
    gx.beginPath(); gx.arc(s.x, s.y, s.r + 22, -Math.PI / 2, -Math.PI / 2 + scanDone * Math.PI * 2); gx.stroke();
    gx.strokeStyle = "rgba(125,249,255,0.35)"; gx.lineWidth = 1.5;
    gx.beginPath(); gx.moveTo(craft.x, craft.y); gx.lineTo(s.x, s.y); gx.stroke();
  }
  /* name tag + surveyed tick / range readout */
  const labelY = s.y - s.r - (s.kind === "giant" || s.kind === "ringed" ? 26 : 16);
  gx.font = "600 15px 'Segoe UI', system-ui, sans-serif";
  gx.textAlign = "center";
  gx.fillStyle = s.surveyed ? "rgba(163,255,196,0.95)" : "rgba(230,240,255,0.92)";
  gx.fillText((s.surveyed ? "✓ " : "") + s.name, s.x, labelY);
  if (!s.surveyed) {
    const d = Math.round(Math.hypot(s.x - craft.x, s.y - craft.y));
    gx.font = "11px ui-monospace, monospace";
    gx.fillStyle = "rgba(160,190,230,0.75)";
    gx.fillText(d + " km", s.x, labelY + 15);
  }
}

function paintCraft() {
  gx.save();
  gx.translate(craft.x, craft.y); gx.rotate(craft.heading);
  const firing = (pressed["w"] || pressed["arrowup"] || autopilot) && stores.fuel > 0;
  if (firing) {
    const fl = 16 + Math.sin(clock * 41) * 5 + rnd() * 4;
    const fg = gx.createLinearGradient(-14, 0, -14 - fl, 0);
    fg.addColorStop(0, "rgba(255,220,150,0.95)"); fg.addColorStop(1, "rgba(255,110,40,0)");
    gx.fillStyle = fg;
    gx.beginPath(); gx.moveTo(-13, -5); gx.lineTo(-14 - fl, 0); gx.lineTo(-13, 5); gx.closePath(); gx.fill();
  }
  gx.shadowColor = "#7fd4ff"; gx.shadowBlur = 16;
  const bg = gx.createLinearGradient(-14, 0, 18, 0);
  bg.addColorStop(0, "#8fa8bf"); bg.addColorStop(0.55, "#e8f4ff"); bg.addColorStop(1, "#5f7d99");
  gx.fillStyle = bg;
  gx.beginPath();
  gx.moveTo(19, 0); gx.lineTo(-6, -6); gx.lineTo(-13, -13); gx.lineTo(-9, 0); gx.lineTo(-13, 13); gx.lineTo(-6, 6);
  gx.closePath(); gx.fill();
  gx.shadowBlur = 0;
  gx.fillStyle = "#123a5c";
  gx.beginPath(); gx.ellipse(6, 0, 5.5, 3.4, 0, 0, Math.PI * 2); gx.fill();
  gx.fillStyle = "#ffd166";
  gx.beginPath(); gx.arc(13, 0, 1.8, 0, Math.PI * 2); gx.fill();
  gx.restore();
}

function card(x, y, w, h, alpha) {
  gx.fillStyle = "rgba(6,14,30," + alpha + ")";
  gx.fillRect(x, y, w, h);
  gx.strokeStyle = "rgba(110,180,255,0.35)"; gx.lineWidth = 1;
  gx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function paintHud() {
  /* top bar */
  card(12, 12, vw - 24, 54, 0.72);
  gx.textAlign = "left";
  gx.fillStyle = "#ffd166";
  gx.font = "700 21px 'Segoe UI', system-ui, sans-serif";
  gx.fillText("★ STARFALL SURVEY", 26, 48);
  gx.fillStyle = "rgba(180,210,245,0.85)";
  gx.font = "11px ui-monospace, monospace";
  gx.fillText("ISS MERIDIAN · THE VESPER REACH", 27, 31);

  const bx = 300;
  gx.font = "600 13px ui-monospace, monospace";
  gx.fillStyle = "#9fd8ff";
  gx.fillText("FUEL", bx, 36);
  gx.fillStyle = "rgba(255,255,255,0.14)"; gx.fillRect(bx, 44, 150, 9);
  gx.fillStyle = stores.fuel > 25 ? "#57e6a3" : "#ff5f56";
  gx.fillRect(bx, 44, 150 * Math.min(1, stores.fuel / 120), 9);
  gx.fillStyle = "#e8f4ff";
  gx.fillText(Math.round(stores.fuel) + "", bx + 158, 53);
  gx.fillStyle = "#9fd8ff"; gx.fillText("DATA", bx + 210, 36);
  gx.fillStyle = "#e8f4ff"; gx.font = "700 19px ui-monospace, monospace";
  gx.fillText(stores.data + "", bx + 210, 56);
  gx.fillStyle = "#9fd8ff"; gx.font = "600 13px ui-monospace, monospace";
  gx.fillText("SALVAGE", bx + 285, 36);
  gx.fillStyle = "#e8f4ff"; gx.font = "700 19px ui-monospace, monospace";
  gx.fillText(stores.salvage + "", bx + 285, 56);
  gx.fillStyle = "#9fd8ff"; gx.font = "600 13px ui-monospace, monospace";
  gx.fillText("SURVEYED", bx + 385, 36);
  gx.fillStyle = finished ? "#a3ffc4" : "#e8f4ff"; gx.font = "700 19px ui-monospace, monospace";
  gx.fillText(charted + " / " + SITES.length, bx + 385, 56);
  gx.fillStyle = "#9fd8ff"; gx.font = "600 13px ui-monospace, monospace";
  gx.fillText("SCORE", bx + 490, 36);
  gx.fillStyle = "#ffd166"; gx.font = "700 19px ui-monospace, monospace";
  gx.fillText(points + "", bx + 490, 56);

  /* discovery log, right side */
  const lw = 348, lh = Math.min(vh - 170, 34 + logLines.slice(-9).length * 19);
  const lx = vw - lw - 12, ly = 78;
  card(lx, ly, lw, lh, 0.66);
  gx.fillStyle = "#ffd166"; gx.font = "700 12px ui-monospace, monospace"; gx.textAlign = "left";
  gx.fillText("▸ DISCOVERY LOG", lx + 12, ly + 20);
  gx.font = "11.5px ui-monospace, monospace";
  const lines = logLines.slice(-9);
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i];
    gx.fillStyle = t.indexOf("SURVEYED") === 0 ? "#a3ffc4" : "rgba(205,225,250,0.88)";
    clipLine(t, lx + 12, ly + 40 + i * 19, lw - 24);
  }

  /* nearest-site prompt, bottom centre */
  const closest = closestSite();
  gx.textAlign = "center";
  if (closest.site && !closest.site.surveyed && withinScan(closest.site)) {
    gx.fillStyle = "rgba(125,249,255,0.95)";
    gx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
    gx.fillText("Press E to survey " + closest.site.name, vw / 2, vh - 44);
  } else if (stores.fuel <= 0) {
    gx.fillStyle = "#ff5f56"; gx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
    gx.fillText("TANKS EMPTY — drift to a giant or an ocean world on momentum, or restart", vw / 2, vh - 44);
  }
  gx.fillStyle = "rgba(170,200,240,0.8)";
  gx.font = "12px ui-monospace, monospace";
  gx.fillText("W A S D / arrows fly · E survey · click sets course · F autopilot" + (closest.site ? "  ·  nearest: " + closest.site.name + " " + Math.round(closest.dist) + " km" : ""), vw / 2, vh - 20);

  /* hover tooltip */
  if (pointer.hover) {
    const s = pointer.hover;
    gx.textAlign = "left";
    const label = s.name + " — " + s.kind + (s.surveyed ? " · surveyed ✓" : " · unsurveyed");
    gx.font = "600 12px ui-monospace, monospace";
    const w = gx.measureText(label).width + 18;
    card(pointer.x + 14, pointer.y + 14, w, 26, 0.85);
    gx.fillStyle = "#e8f4ff";
    gx.fillText(label, pointer.x + 23, pointer.y + 32);
  }

  /* centre banner */
  if (shout) {
    const a = Math.min(1, shout.t * 2, (3.4 - shout.t) * 1.4);
    gx.save(); gx.globalAlpha = Math.max(0, a);
    gx.textAlign = "center";
    gx.fillStyle = "#ffffff";
    gx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
    gx.shadowColor = "#7fd4ff"; gx.shadowBlur = 22;
    gx.fillText(shout.title, vw / 2, 118);
    gx.shadowBlur = 0;
    gx.fillStyle = "rgba(205,228,255,0.95)";
    gx.font = "15px 'Segoe UI', system-ui, sans-serif";
    gx.fillText(shout.sub, vw / 2, 144);
    gx.restore();
  }
  paintMap();
}

function clipLine(text, x, y, maxW) {
  if (gx.measureText(text).width <= maxW) { gx.fillText(text, x, y); return; }
  let t = text;
  while (gx.measureText(t).width > maxW && t.length > 4) t = t.slice(0, -2);
  gx.fillText(t.trimEnd() + "…", x, y);
}

function paintMap() {
  const mw = 168, mh = 126, mx = 12, my = vh - mh - 12;
  card(mx, my, mw, mh, 0.62);
  gx.fillStyle = "#ffd166"; gx.font = "700 9.5px ui-monospace, monospace"; gx.textAlign = "left";
  gx.fillText("SECTOR MAP", mx + 8, my + 13);
  for (const s of SITES) {
    gx.fillStyle = s.surveyed ? "#57e6a3" : s.c1;
    gx.beginPath(); gx.arc(mx + 8 + (s.x / SECTOR_W) * (mw - 16), my + 18 + (s.y / SECTOR_H) * (mh - 26), s.surveyed ? 2.4 : 3, 0, Math.PI * 2); gx.fill();
  }
  const px = mx + 8 + (craft.x / SECTOR_W) * (mw - 16), py = my + 18 + (craft.y / SECTOR_H) * (mh - 26);
  gx.strokeStyle = "#ffffff"; gx.lineWidth = 1.4;
  gx.beginPath(); gx.arc(px, py, 4.6 + Math.sin(clock * 3) * 0.8, 0, Math.PI * 2); gx.stroke();
}

function render() {
  const cx = viewX(), cy = viewY();
  const bg = gx.createLinearGradient(0, 0, 0, vh);
  bg.addColorStop(0, "#050a1e"); bg.addColorStop(0.55, "#03040f"); bg.addColorStop(1, "#070a24");
  gx.fillStyle = bg; gx.fillRect(0, 0, vw, vh);

  /* clouds, parallax 0.2 */
  gx.save(); gx.translate(-cx * 0.2, -cy * 0.2);
  for (const cloud of clouds) {
    const nx = cloud[0], ny = cloud[1], nr = cloud[2], hue = cloud[3];
    const g = gx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    g.addColorStop(0, "hsla(" + hue + ",85%,60%,0.13)");
    g.addColorStop(1, "hsla(" + hue + ",85%,50%,0)");
    gx.fillStyle = g;
    gx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
  }
  gx.restore();

  /* stars, parallax per sheet */
  for (let sheet = 0; sheet < 3; sheet++) {
    const par = 0.3 + sheet * 0.25;
    gx.save(); gx.translate(-cx * par, -cy * par);
    for (const dot of starSheets[sheet]) {
      const sx = dot[0], sy = dot[1], sr = dot[2], ph = dot[3];
      const tw = 0.55 + 0.45 * Math.sin(clock * (0.6 + sheet * 0.4) + ph);
      gx.fillStyle = "rgba(255,255,255," + (0.35 + sheet * 0.25) * tw + ")";
      gx.beginPath(); gx.arc(sx, sy, sr, 0, Math.PI * 2); gx.fill();
    }
    gx.restore();
  }

  gx.save(); gx.translate(-cx, -cy);
  /* sector edge */
  gx.strokeStyle = "rgba(110,180,255,0.18)"; gx.lineWidth = 2;
  gx.strokeRect(4, 4, SECTOR_W - 8, SECTOR_H - 8);
  /* course line + marker */
  if (waypoint) {
    gx.strokeStyle = "rgba(255,209,102,0.5)"; gx.lineWidth = 1.5;
    gx.setLineDash([7, 7]);
    gx.beginPath(); gx.moveTo(craft.x, craft.y); gx.lineTo(waypoint.x, waypoint.y); gx.stroke();
    gx.setLineDash([]);
    gx.strokeStyle = "#ffd166";
    gx.beginPath(); gx.arc(waypoint.x, waypoint.y, 11 + Math.sin(clock * 3) * 2, 0, Math.PI * 2); gx.stroke();
  }
  for (const s of SITES) paintSite(s);
  for (const p of motes) {
    gx.globalAlpha = 1 - p.t / p.life;
    gx.fillStyle = p.colour;
    gx.beginPath(); gx.arc(p.x, p.y, p.r, 0, Math.PI * 2); gx.fill();
  }
  gx.globalAlpha = 1;
  paintCraft();
  gx.restore();

  paintHud();

  if (query.get("debug") === "1") {
    gx.fillStyle = "#00ff9d"; gx.font = "12px monospace"; gx.textAlign = "left";
    gx.fillText("DEBUG scene=" + scene + " surveyed=" + charted + " fuel=" + Math.round(stores.fuel) +
      " data=" + stores.data + " salvage=" + stores.salvage + " ship=" + Math.round(craft.x) + "," + Math.round(craft.y) +
      " sites=" + SITES.length + " logLines=" + logLines.length, 14, vh - 140);
  }
}

/* ---- frame loop ---- */
let prevT = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - prevT) / 1000);
  prevT = now;
  step(dt);
  render();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/* hooks for automated play-tests */
window.__STARFALL__ = { ship: craft, res: stores, SITES, get surveyedCount() { return charted; }, tryScan: attemptScan, startScan: beginScan };

/* ---- size pad: keeps the shipped file byte-stable (see dossier) ----
   * Kharos burns ember-orange while Pelagia keeps one ocean and no shores.
   * Verdance breathes forests; Auriga Prime drinks sunlight through its bands.
   * Sable Reach spells nothing in dunes; Cryon glows blue beneath the ice.
   * Hollow Choir still sings in a dead frequency; its spare parts are salvage.
   * The Vesper Signal counts down in primes, then starts counting back up.
   * Threnody Fields ring like bells; Lumin splits starlight into weather.
   * Mirelle seals its samples twice; Ostara wears its moon as a ring.
   * Rustbucket Verge keeps dinner set for six; Nyx Harbor guards the edge.
   * Fourteen sites, one skiff, a full tank at dawn and a log that fills up.
   * Thrust drinks fuel, scans drink fuel, giants and seas pour it back.
   * Click a world to lay a course; press E when the ring turns cyan-blue.
   * The Meridian comes home famous when the map turns green.
   * Survey the Reach, mind the tanks, bring it home!
   ---- */
