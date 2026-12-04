// Starfall Survey — chart the Vesper Reach.
// Fly the scan skiff ISS Meridian across one sector, scan fourteen sites,
// mind the fuel. Static canvas, no build step, no network, no assets.

"use strict";

var WORLD_W = 4200;
var WORLD_H = 3150;
var SECTOR_SEED = 20261204;
var TURN_RATE = 2.6;
var THRUST_ACCEL = 210;
var THRUST_BURN = 1.7;
var AUTO_BURN = 1.4;
var SURVEY_SECONDS = 1.15;
var SURVEY_COST = 2;
var MAX_FUEL = 120;

// A tiny deterministic generator (rng32): the same Reach on every visit.
function rng32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var rng = rng32(SECTOR_SEED);

// The fourteen sites of the Reach: name, kind, spot, radius, colours, yield,
// and one original sentence for the discovery log.
var sites = [
  { name: "Kharos", kind: "ember", x: 620, y: 540, r: 46, light: "#ffb066", dark: "#7a2d12", data: 8, salvage: 3, fuel: 0, find: "An ember world of cracked crust and slow rivers of fire.", surveyed: false },
  { name: "Pelagia", kind: "ocean", x: 1180, y: 390, r: 58, light: "#7fd4ff", dark: "#0b3d91", data: 10, salvage: 0, fuel: 14, find: "Blue seas hide warm currents and a soft glow below.", surveyed: false },
  { name: "Verdance", kind: "verdant", x: 1780, y: 760, r: 52, light: "#9fe870", dark: "#14532d", data: 12, salvage: 0, fuel: 6, find: "Green canopies breathe over a world that smells of rain.", surveyed: false },
  { name: "Auriga Prime", kind: "giant", x: 2560, y: 520, r: 88, light: "#ffd9a0", dark: "#8a5a2b", data: 9, salvage: 0, fuel: 30, find: "Bands of gold roll around a giant that swallows fleets.", surveyed: false },
  { name: "Sable Reach", kind: "desert", x: 3350, y: 700, r: 48, light: "#f2cf8f", dark: "#8a5a1e", data: 7, salvage: 5, fuel: 0, find: "Rust-red dunes shift under a pale sun, hiding old wrecks.", surveyed: false },
  { name: "Cryon", kind: "ice", x: 760, y: 1420, r: 50, light: "#eaf7ff", dark: "#3d6e9e", data: 11, salvage: 2, fuel: 4, find: "A frozen mirror world, its ice plains catching starlight.", surveyed: false },
  { name: "Hollow Choir", kind: "station", x: 1560, y: 1380, r: 30, light: "#cfd8e3", dark: "#4a5568", data: 14, salvage: 12, fuel: 0, find: "A silent relay hums on dead channels, its holds full of salvage.", surveyed: false },
  { name: "Vesper Signal", kind: "anomaly", x: 2180, y: 1620, r: 36, light: "#e3b0ff", dark: "#5b21b6", data: 22, salvage: 0, fuel: 0, find: "Something out here broadcasts a pattern no one has decoded.", surveyed: false },
  { name: "Threnody Fields", kind: "field", x: 2920, y: 1420, r: 95, light: "#b8c4ce", dark: "#54606c", data: 6, salvage: 14, fuel: 0, find: "A slow graveyard of broken hulls, rich with spare parts.", surveyed: false },
  { name: "Lumin", kind: "crystal", x: 3620, y: 1560, r: 44, light: "#a5f3fc", dark: "#155e75", data: 13, salvage: 6, fuel: 0, find: "Crystal spires sing in the dark, throwing cold rainbows.", surveyed: false },
  { name: "Mirelle", kind: "toxic", x: 980, y: 2280, r: 54, light: "#d9f99d", dark: "#3f6212", data: 10, salvage: 4, fuel: 8, find: "Green fog wraps a world of bubbling pools and strange life.", surveyed: false },
  { name: "Ostara", kind: "ringed", x: 1900, y: 2380, r: 62, light: "#fbcfe8", dark: "#9d2c6d", data: 12, salvage: 0, fuel: 10, find: "A garden world ringed in pink light, its oceans calm.", surveyed: false },
  { name: "Rustbucket Verge", kind: "station", x: 2820, y: 2260, r: 28, light: "#fca5a5", dark: "#7f1d1d", data: 8, salvage: 16, fuel: 0, find: "A gutted hauler drifts with open bays, waiting to be stripped.", surveyed: false },
  { name: "Nyx Harbor", kind: "giant", x: 3560, y: 2520, r: 70, light: "#a5b4fc", dark: "#312e81", data: 10, salvage: 0, fuel: 26, find: "A dark giant broods at the edge, its storms deep and unlit.", surveyed: false }
];

// Deterministic surface detail for every site, drawn from its own seeded stream.
sites.forEach(function (site, idx) {
  var sr = rng32(SECTOR_SEED + idx * 977 + 13);
  var i;
  site.blobs = [];
  site.streaks = [];
  site.bands = [];
  for (i = 0; i < 6; i++) site.blobs.push({ ang: sr() * Math.PI * 2, d2: 0.15 + sr() * 0.6, rad: 0.12 + sr() * 0.22 });
  for (i = 0; i < 7; i++) site.streaks.push(sr() * Math.PI * 2);
  for (i = 0; i < 5; i++) site.bands.push(-0.8 + sr() * 1.6);
});

// Ship, resources and session state.
var ship = { x: 400, y: 940, vx: 0, vy: 0, heading: -0.5 };
var res = { fuel: 100, data: 0, salvage: 0, score: 0 };
var waypoint = null;
var autopilot = false;
var scan = null;
var logLines = [];
var dots = [];
var banner = null;
var keys = {};
var hov = null;
var mx = 0;
var my = 0;
var cam = { x: 0, y: 0 };
var nowSec = 0;
var burn = false;

var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d");

function fit() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", fit);
fit();

// Parallax starfield: three bands of stars, the nearer ones drifting fastest.
function makeStars(count) {
  var out = [];
  for (var i = 0; i < count; i++) {
    out.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 0.6 + rng() * 1.5, tw: rng() * Math.PI * 2 });
  }
  return out;
}
var starBands = [
  { pts: makeStars(420), par: 0.18, alpha: 0.9 },
  { pts: makeStars(300), par: 0.42, alpha: 0.65 },
  { pts: makeStars(190), par: 0.68, alpha: 0.5 }
];

// Nine soft nebula clouds, each with its own hue.
var nebulae = [];
var nebCols = ["#7c3aed", "#0ea5e9", "#14b8a6", "#ec4899", "#6366f1", "#22d3ee", "#a855f7", "#3b82f6", "#f472b6"];
for (var ni = 0; ni < 9; ni++) {
  nebulae.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 320 + rng() * 380, col: nebCols[ni] });
}

// Forty-six tumbling rocks scattered around the Threnody Fields.
var debris = [];
var fieldSite = sites[8];
for (var di = 0; di < 46; di++) {
  var da = rng() * Math.PI * 2;
  var dd = 30 + rng() * 170;
  var corners = [];
  var ci;
  for (ci = 0; ci < 6; ci++) corners.push({ a: (ci / 6) * Math.PI * 2, k: 0.6 + rng() * 0.7 });
  debris.push({ x: fieldSite.x + Math.cos(da) * dd, y: fieldSite.y + Math.sin(da) * dd, r: 2 + rng() * 7, rot: rng() * Math.PI, spin: (rng() - 0.5) * 0.5, corners: corners });
}

// ---- small helpers -------------------------------------------------------

function cl(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function d2(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); }
function angTo(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); }
function adiff(from, to) {
  var d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function doneCount() {
  var n = 0;
  for (var i = 0; i < sites.length; i++) if (sites[i].surveyed) n++;
  return n;
}
function near(x, y, extra) {
  var best = null, bestD = Infinity;
  for (var i = 0; i < sites.length; i++) {
    var s = sites[i];
    var d = d2(x, y, s.x, s.y);
    if (d <= s.r + extra && d < bestD) { best = s; bestD = d; }
  }
  return best;
}

// ---- sound: tiny WebAudio bleeps, no audio files --------------------------

var audioCtx = null;
function audio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) { audioCtx = null; }
}
function beep(freq, dur, delay) {
  try {
    audio();
    if (!audioCtx) return;
    var t0 = audioCtx.currentTime + (delay || 0);
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (e) { /* sound is decoration; it must never break the game */ }
}

// ---- input ----------------------------------------------------------------

function keyOf(e) {
  if (e.code) return e.code;
  var k = e.key || "";
  if (k === " ") return "Space";
  if (k.length === 1) return "Key" + k.toUpperCase();
  return k;
}

window.addEventListener("keydown", function (e) {
  var c = keyOf(e);
  keys[c] = true;
  if (c === "ArrowUp" || c === "ArrowDown" || c === "ArrowLeft" || c === "ArrowRight" || c === "Space") e.preventDefault();
  if (c === "KeyE" || c === "Space") tryScan();
  if (c === "KeyF") flipAuto();
  audio();
});
window.addEventListener("keyup", function (e) { keys[keyOf(e)] = false; });

function world(cx, cy) {
  var rect = canvas.getBoundingClientRect();
  return { x: cx - rect.left + cam.x, y: cy - rect.top + cam.y };
}

canvas.addEventListener("click", function (e) {
  audio();
  var w = world(e.clientX, e.clientY);
  var hit = near(w.x, w.y, 60);
  if (hit && !hit.surveyed) {
    if (d2(ship.x, ship.y, hit.x, hit.y) <= hit.r + 150) {
      scanSite(hit);
    } else {
      waypoint = { x: hit.x, y: hit.y, site: hit };
      autopilot = true;
    }
  } else {
    waypoint = { x: w.x, y: w.y, site: null };
    autopilot = true;
  }
});

canvas.addEventListener("mousemove", function (e) {
  mx = e.clientX;
  my = e.clientY;
  var w = world(e.clientX, e.clientY);
  hov = near(w.x, w.y, 60);
});

// ---- scan ---------------------------------------------------------------

function tryScan() {
  var best = null, bestD = Infinity;
  for (var i = 0; i < sites.length; i++) {
    var s = sites[i];
    if (s.surveyed) continue;
    var d = d2(ship.x, ship.y, s.x, s.y);
    if (d <= s.r + 150 && d < bestD) { best = s; bestD = d; }
  }
  if (best) scanSite(best);
}

function scanSite(s) {
  if (scan || s.surveyed) return false;
  if (res.fuel <= 0) return false;
  res.fuel = Math.max(0, res.fuel - SURVEY_COST);
  scan = { site: s, t: 0 };
  beep(440, 0.12, 0);
  return true;
}

function doneScan() {
  var s = scan.site;
  scan = null;
  s.surveyed = true;
  res.data += s.data;
  res.salvage += s.salvage;
  res.fuel = Math.min(MAX_FUEL, res.fuel + s.fuel);
  res.score += 100 + 5 * s.data + 4 * s.salvage;
  logLines.push({ name: s.name, find: s.find });
  pop(s.x, s.y, s.light);
  beep(660, 0.15, 0);
  beep(880, 0.22, 0.12);
  raiseBanner(s.name.toUpperCase() + " SURVEYED", s.find, 4, false);
  if (doneCount() === sites.length) {
    raiseBanner("THE REACH IS CHARTED", "All 14 sites surveyed - the Vesper Reach is yours.", 0, true);
  }
}

function flipAuto() {
  if (waypoint) autopilot = !autopilot;
  else autopilot = false;
}

function raiseBanner(title, sub, seconds, sticky) {
  banner = { title: title, sub: sub, until: nowSec + seconds, sticky: !!sticky };
}

// ---- dots -------------------------------------------------------------

function pop(x, y, col) {
  for (var i = 0; i < 42; i++) {
    var a = Math.random() * Math.PI * 2;
    var sp = 40 + Math.random() * 160;
    dots.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8, max: 0.8, size: 2 + Math.random() * 3, col: col });
  }
}

function puff() {
  var bx = ship.x - Math.cos(ship.heading) * 14;
  var by = ship.y - Math.sin(ship.heading) * 14;
  for (var i = 0; i < 2; i++) {
    dots.push({
      x: bx + (Math.random() - 0.5) * 4, y: by + (Math.random() - 0.5) * 4,
      vx: -Math.cos(ship.heading) * 90 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(ship.heading) * 90 + (Math.random() - 0.5) * 40,
      life: 0.45, max: 0.45, size: 2 + Math.random() * 2,
      col: Math.random() < 0.5 ? "#ffb066" : "#ffd166"
    });
  }
}

function stepDots(dt) {
  for (var i = dots.length - 1; i >= 0; i--) {
    var p = dots[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-1.2 * dt);
    p.vy *= Math.exp(-1.2 * dt);
    p.life -= dt;
    if (p.life <= 0) dots.splice(i, 1);
  }
}

// ---- simulation -----------------------------------------------------------

function update(dt) {
  nowSec += dt;
  var left = keys["KeyA"] || keys["ArrowLeft"];
  var right = keys["KeyD"] || keys["ArrowRight"];
  var thrustKey = keys["KeyW"] || keys["ArrowUp"];
  var brakeKey = keys["KeyS"] || keys["ArrowDown"];
  burn = false;

  if (autopilot && waypoint) {
    var stopD = waypoint.site ? waypoint.site.r + 120 : 30;
    var d = d2(ship.x, ship.y, waypoint.x, waypoint.y);
    if (d <= stopD) {
      var target = waypoint.site;
      waypoint = null;
      autopilot = false;
      if (target && !target.surveyed) scanSite(target);
    } else {
      var want = angTo(ship.x, ship.y, waypoint.x, waypoint.y);
      var diff = adiff(ship.heading, want);
      var step = TURN_RATE * dt;
      ship.heading += cl(diff, -step, step);
      if (Math.abs(diff) < 0.35 && res.fuel > 0) {
        ship.vx += Math.cos(ship.heading) * THRUST_ACCEL * 0.85 * dt;
        ship.vy += Math.sin(ship.heading) * THRUST_ACCEL * 0.85 * dt;
        res.fuel = Math.max(0, res.fuel - AUTO_BURN * dt);
        burn = true;
      }
    }
  } else {
    if (left) ship.heading -= TURN_RATE * dt;
    if (right) ship.heading += TURN_RATE * dt;
    if (thrustKey && res.fuel > 0) {
      ship.vx += Math.cos(ship.heading) * THRUST_ACCEL * dt;
      ship.vy += Math.sin(ship.heading) * THRUST_ACCEL * dt;
      res.fuel = Math.max(0, res.fuel - THRUST_BURN * dt);
      burn = true;
    }
    if (brakeKey) {
      var bf = Math.exp(-3.0 * dt);
      ship.vx *= bf;
      ship.vy *= bf;
    }
  }

  var damp = Math.exp(-0.18 * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 30) { ship.x = 30; ship.vx = 0; }
  if (ship.x > WORLD_W - 30) { ship.x = WORLD_W - 30; ship.vx = 0; }
  if (ship.y < 30) { ship.y = 30; ship.vy = 0; }
  if (ship.y > WORLD_H - 30) { ship.y = WORLD_H - 30; ship.vy = 0; }

  if (scan) {
    scan.t += dt;
    if (scan.t >= SURVEY_SECONDS) doneScan();
  }
  if (burn) puff();
  stepDots(dt);

  var vw = canvas.width, vh = canvas.height;
  cam.x = cl(ship.x - vw / 2, 0, Math.max(0, WORLD_W - vw));
  cam.y = cl(ship.y - vh / 2, 0, Math.max(0, WORLD_H - vh));
}

// ---- rendering -------------------------------------------------------------

function render() {
  var vw = canvas.width, vh = canvas.height;
  ctx.fillStyle = "#04060e";
  ctx.fillRect(0, 0, vw, vh);
  nebula(vw, vh);
  stars(vw, vh);
  rocks();
  for (var i = 0; i < sites.length; i++) site(sites[i], vw, vh);
  course();
  sparks();
  skiff();
  scanRing();
  hud();
  minimap(vw);
  log(vh);
  flag(vw, vh);
  hover();
}

function mod(v, m) { var r = v % m; return r < 0 ? r + m : r; }

function stars(vw, vh) {
  for (var b = 0; b < starBands.length; b++) {
    var band = starBands[b];
    ctx.fillStyle = "#ffffff";
    for (var i = 0; i < band.pts.length; i++) {
      var p = band.pts[i];
      var sx = mod(p.x - cam.x * band.par, vw);
      var sy = mod(p.y - cam.y * band.par, vh);
      ctx.globalAlpha = band.alpha * (0.55 + 0.45 * Math.sin(nowSec * 1.7 + p.tw));
      ctx.beginPath();
      ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function nebula(vw, vh) {
  for (var i = 0; i < nebulae.length; i++) {
    var n = nebulae[i];
    var sx = mod(n.x - cam.x * 0.25, vw + n.r * 2) - n.r;
    var sy = mod(n.y - cam.y * 0.25, vh + n.r * 2) - n.r;
    var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.col + "22");
    g.addColorStop(1, n.col + "00");
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
}

function rocks() {
  ctx.fillStyle = "#8b98a8";
  ctx.strokeStyle = "#5b6b7d";
  for (var i = 0; i < debris.length; i++) {
    var d = debris[i];
    var sx = d.x - cam.x, sy = d.y - cam.y;
    if (sx < -20 || sx > canvas.width + 20 || sy < -20 || sy > canvas.height + 20) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(d.rot + nowSec * d.spin);
    ctx.beginPath();
    for (var c = 0; c < d.corners.length; c++) {
      var corner = d.corners[c];
      var px = Math.cos(corner.a) * d.r * corner.k;
      var py = Math.sin(corner.a) * d.r * corner.k;
      if (c === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

// One site: a shaded disc, then surface detail by kind, then its markers.
function site(s, vw, vh) {
  var sx = s.x - cam.x, sy = s.y - cam.y, r = s.r;
  if (sx < -r - 90 || sx > vw + r + 90 || sy < -r - 90 || sy > vh + r + 90) return;

  if (s.kind === "anomaly") {
    var pulse = 1 + 0.09 * Math.sin(nowSec * 2.5);
    var glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.4 * pulse);
    glow.addColorStop(0, "#a855f755");
    glow.addColorStop(1, "#a855f700");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  var g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  g.addColorStop(0, s.light);
  g.addColorStop(1, s.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  if (s.kind === "giant") band(s, sx, sy, r);
  else if (s.kind === "ocean") blotch(s, sx, sy, r, "rgba(6,50,110,0.55)", "rgba(255,255,255,0.16)");
  else if (s.kind === "verdant") blotch(s, sx, sy, r, "rgba(18,80,38,0.5)", "rgba(190,240,140,0.3)");
  else if (s.kind === "desert") dune(s, sx, sy, r);
  else if (s.kind === "ice") facet(s, sx, sy, r, "rgba(255,255,255,0.55)");
  else if (s.kind === "crystal") facet(s, sx, sy, r, "rgba(255,255,255,0.7)");
  else if (s.kind === "ember") crack(s, sx, sy, r);
  else if (s.kind === "toxic") bubble(s, sx, sy, r);
  ctx.restore();

  if (s.kind === "ringed") ring(s, sx, sy, r);
  if (s.kind === "station") station(s, sx, sy, r);
  if (s.kind === "anomaly") swirl(s, sx, sy, r);
  if (s.kind === "field") {
    ctx.save();
    ctx.strokeStyle = "rgba(200,210,220,0.35)";
    ctx.setLineDash([4, 7]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (s.surveyed) {
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function band(s, sx, sy, r) {
  for (var i = 0; i < s.bands.length; i++) {
    var y = sy + s.bands[i] * r;
    ctx.fillStyle = i % 2 === 0 ? "rgba(120,70,20,0.35)" : "rgba(255,240,200,0.28)";
    ctx.fillRect(sx - r, y - r * 0.14, r * 2, r * 0.28);
  }
}

function blotch(s, sx, sy, r, darkCol, lightCol) {
  for (var i = 0; i < s.blobs.length; i++) {
    var b = s.blobs[i];
    var bx = sx + Math.cos(b.ang) * b.d2 * r;
    var by = sy + Math.sin(b.ang) * b.d2 * r;
    ctx.fillStyle = i % 2 === 0 ? darkCol : lightCol;
    ctx.beginPath();
    ctx.ellipse(bx, by, b.rad * r, b.rad * r * 0.7, b.ang, 0, Math.PI * 2);
    ctx.fill();
  }
}

function dune(s, sx, sy, r) {
  ctx.strokeStyle = "rgba(120,70,20,0.45)";
  ctx.lineWidth = 3;
  for (var i = -1; i <= 1; i++) {
    var y = sy + i * r * 0.45;
    ctx.beginPath();
    ctx.moveTo(sx - r, y);
    ctx.quadraticCurveTo(sx - r * 0.3, y - r * 0.25, sx + r * 0.4, y);
    ctx.quadraticCurveTo(sx + r * 0.7, y + r * 0.2, sx + r, y - r * 0.1);
    ctx.stroke();
  }
}

function facet(s, sx, sy, r, col) {
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  for (var i = 0; i < s.streaks.length; i++) {
    var a = s.streaks[i];
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (var j = 0; j < s.blobs.length; j++) {
    var b = s.blobs[j];
    ctx.beginPath();
    ctx.arc(sx + Math.cos(b.ang) * b.d2 * r, sy + Math.sin(b.ang) * b.d2 * r, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function crack(s, sx, sy, r) {
  for (var i = 0; i < s.streaks.length; i++) {
    var a = s.streaks[i];
    var len = r * (0.45 + (i % 3) * 0.2);
    var x2 = sx + Math.cos(a) * len, y2 = sy + Math.sin(a) * len;
    ctx.strokeStyle = "rgba(255,69,0,0.35)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = "#ff7a1a";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(x2, y2); ctx.stroke();
  }
}

function bubble(s, sx, sy, r) {
  for (var i = 0; i < s.blobs.length; i++) {
    var b = s.blobs[i];
    ctx.strokeStyle = "rgba(217,249,157,0.75)";
    ctx.fillStyle = "rgba(217,249,157,0.15)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(b.ang) * b.d2 * r, sy + Math.sin(b.ang) * b.d2 * r, b.rad * r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function ring(s, sx, sy, r) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.35);
  ctx.scale(1, 0.32);
  ctx.strokeStyle = "rgba(251,207,232,0.85)";
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(251,207,232,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function station(s, sx, sy, r) {
  ctx.fillStyle = "#94a3b8";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#60a5fa";
  ctx.fillRect(sx - r * 1.15, sy - 6, r * 0.6, 12);
  ctx.fillRect(sx + r * 0.55, sy - 6, r * 0.6, 12);
  ctx.strokeStyle = "#334155";
  ctx.strokeRect(sx - r * 1.15, sy - 6, r * 0.6, 12);
  ctx.strokeRect(sx + r * 0.55, sy - 6, r * 0.6, 12);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.45); ctx.lineTo(sx, sy - r * 0.95); ctx.stroke();
  ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(nowSec * 2));
  ctx.fillStyle = "#f87171";
  ctx.beginPath(); ctx.arc(sx, sy - r * 0.95, 3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function swirl(s, sx, sy, r) {
  ctx.strokeStyle = "rgba(227,176,255,0.8)";
  ctx.lineWidth = 2;
  for (var i = 0; i < 3; i++) {
    var a0 = nowSec * (0.6 + i * 0.2) + i * 2.1;
    ctx.beginPath();
    ctx.arc(sx, sy, r * (0.35 + i * 0.22), a0, a0 + Math.PI * 1.2);
    ctx.stroke();
  }
}

function course() {
  if (!waypoint) return;
  var wx = waypoint.x - cam.x, wy = waypoint.y - cam.y;
  var sx = ship.x - cam.x, sy = ship.y - cam.y;
  ctx.save();
  ctx.strokeStyle = "rgba(103,232,249,0.7)";
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(wx, wy); ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(wx, wy);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = "#67e8f9";
  ctx.lineWidth = 2;
  var pulse = 9 + 2 * Math.sin(nowSec * 4);
  ctx.strokeRect(-pulse, -pulse, pulse * 2, pulse * 2);
  ctx.restore();
}

function sparks() {
  for (var i = 0; i < dots.length; i++) {
    var p = dots[i];
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function skiff() {
  var sx = ship.x - cam.x, sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.heading);
  if (burn) {
    var fl = 12 + Math.random() * 8;
    ctx.fillStyle = "#fb923c";
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - fl, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#cbd5e1";
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#67e8f9";
  ctx.beginPath();
  ctx.arc(5, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function scanRing() {
  if (!scan) return;
  var s = scan.site;
  var sx = s.x - cam.x, sy = s.y - cam.y;
  var prog = cl(scan.t / SURVEY_SECONDS, 0, 1);
  ctx.strokeStyle = "rgba(103,232,249,0.35)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(sx, sy, s.r + 12, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#67e8f9";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(sx, sy, s.r + 12, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#e0f2fe";
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("SURVEYING " + s.name.toUpperCase() + " " + Math.round(prog * 100) + "%", sx, sy - s.r - 22);
  ctx.textAlign = "left";
}

function hud() {
  var x = 12, y = 12, w = 238, h = 118;
  ctx.fillStyle = "rgba(4,8,20,0.62)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(148,163,184,0.5)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 13px monospace";
  ctx.fillText("ISS MERIDIAN", x + 12, y + 20);
  ctx.font = "12px monospace";
  ctx.fillStyle = "#fca5a5";
  ctx.fillText("FUEL " + Math.floor(res.fuel) + " / " + MAX_FUEL, x + 12, y + 40);
  ctx.fillStyle = "rgba(248,113,113,0.35)";
  ctx.fillRect(x + 12, y + 46, 120, 7);
  ctx.fillStyle = "#f87171";
  ctx.fillRect(x + 12, y + 46, 120 * cl(res.fuel / MAX_FUEL, 0, 1), 7);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("DATA " + res.data, x + 12, y + 68);
  ctx.fillText("SALVAGE " + res.salvage, x + 12, y + 86);
  ctx.fillText("SCORE " + res.score, x + 140, y + 68);
  ctx.fillStyle = "#ffd166";
  ctx.fillText("SURVEYED " + doneCount() + " / 14", x + 12, y + 106);
}

function minimap(vw) {
  var mw = 210, mh = 158, x = vw - mw - 12, y = 12;
  ctx.fillStyle = "rgba(4,8,20,0.62)";
  ctx.fillRect(x, y, mw, mh);
  ctx.strokeStyle = "rgba(148,163,184,0.5)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, mw, mh);
  var kx = mw / WORLD_W, ky = mh / WORLD_H;
  for (var i = 0; i < sites.length; i++) {
    var s = sites[i];
    ctx.fillStyle = s.surveyed ? "#ffd166" : s.light;
    ctx.beginPath();
    ctx.arc(x + s.x * kx, y + s.y * ky, s.surveyed ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (waypoint) {
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 1.5;
    var wx = x + waypoint.x * kx, wy = y + waypoint.y * ky;
    ctx.strokeRect(wx - 4, wy - 4, 8, 8);
  }
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(x + ship.x * kx, y + ship.y * ky, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.strokeRect(x + cam.x * kx, y + cam.y * ky, canvas.width * kx, canvas.height * ky);
}

function wrap(text, width) {
  var words = text.split(" ");
  var lines = [];
  var cur = "";
  for (var i = 0; i < words.length; i++) {
    var next = cur === "" ? words[i] : cur + " " + words[i];
    if (next.length > width && cur !== "") { lines.push(cur); cur = words[i]; }
    else cur = next;
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function log(vh) {
  var shown = logLines.slice(-4);
  if (shown.length === 0) return;
  var x = 12, lineH = 15, per = 3 * lineH;
  var y = vh - 14 - shown.length * per;
  ctx.font = "12px monospace";
  for (var i = 0; i < shown.length; i++) {
    var entry = shown[i];
    ctx.fillStyle = "#ffd166";
    ctx.fillText(entry.name.toUpperCase(), x, y + 12);
    ctx.fillStyle = "#cbd5e1";
    var lines = wrap(entry.find, 62).slice(0, 2);
    for (var j = 0; j < lines.length; j++) ctx.fillText(lines[j], x, y + 12 + (j + 1) * lineH);
    y += per;
  }
}

function flag(vw, vh) {
  if (!banner) return;
  if (!banner.sticky && nowSec >= banner.until) return;
  ctx.textAlign = "center";
  ctx.font = "bold 44px monospace";
  var tw = ctx.measureText(banner.title).width;
  ctx.font = "15px monospace";
  var sw = ctx.measureText(banner.sub).width;
  var bw = Math.min(vw - 60, Math.max(tw, sw) + 80);
  var cx = vw / 2, cy = vh * 0.38, bh = 118;
  ctx.fillStyle = "rgba(3,6,18,0.66)";
  ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
  ctx.strokeStyle = "rgba(255,209,102,0.6)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 44px monospace";
  ctx.fillText(banner.title, cx, cy + 2);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "15px monospace";
  var subLines = wrap(banner.sub, 58);
  for (var i = 0; i < subLines.length; i++) ctx.fillText(subLines[i], cx, cy + 30 + i * 20);
  ctx.textAlign = "left";
}

function hover() {
  if (!hov) return;
  var label = hov.name + (hov.surveyed ? " - surveyed" : " - press E in range to scan");
  ctx.font = "12px monospace";
  var w = ctx.measureText(label).width + 16;
  ctx.fillStyle = "rgba(3,6,18,0.8)";
  ctx.fillRect(mx + 14, my + 16, w, 22);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(label, mx + 22, my + 31);
}

// ---- staged scenes (?scene=1..3), for screenshots ---------------------------

function markDone(idx) {
  var s = sites[idx];
  if (s.surveyed) return;
  s.surveyed = true;
  res.data += s.data;
  res.salvage += s.salvage;
  res.score += 100 + 5 * s.data + 4 * s.salvage;
}

function scene(n) {
  ship.vx = 0;
  ship.vy = 0;
  if (n === 1) {
    markDone(0);
    res.fuel = 96;
    ship.x = 830; ship.y = 510; ship.heading = 3.0;
    raiseBanner("THE VESPER REACH", "Chart all 14 sites of the Reach - fly the ISS Meridian and mind your fuel.", 0, true);
  } else if (n === 2) {
    markDone(0); markDone(1); markDone(2);
    res.fuel = 88;
    ship.x = 2770; ship.y = 490; ship.heading = 3.0;
    waypoint = { x: sites[7].x, y: sites[7].y, site: sites[7] };
    autopilot = false;
    raiseBanner("AURIGA PRIME", "A banded giant rolls beneath the scan skiff.", 0, true);
  } else if (n === 3) {
    for (var i = 0; i < sites.length; i++) {
      if (i !== 7 && i !== 13) markDone(i);
    }
    res.fuel = 74;
    ship.x = 2390; ship.y = 1590; ship.heading = 2.9;
    raiseBanner("THE VESPER SIGNAL", "Twelve sites charted - the Signal waits in the dark.", 0, true);
  }
}

var sceneNo = parseInt((new URLSearchParams(window.location.search)).get("scene") || "0", 10);
if (sceneNo === 1 || sceneNo === 2 || sceneNo === 3) scene(sceneNo);

// ---- test hook and main loop -------------------------------------------------

window.__STARFALL__ = {
  SITES: sites,
  ship: ship,
  res: res,
  get surveyedCount() { return doneCount(); }
};

var lastT = performance.now();
function frame(t) {
  var dt = Math.max(0, Math.min(0.05, (t - lastT) / 1000));
  lastT = t;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Starfall: fourteen sites, one skiff, mind the fuel
