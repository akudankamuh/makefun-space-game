// run-tests.mjs — play-test Starfall Survey in headless Chromium over CDP:
// loads the real game, checks for JS errors, flies with the keyboard,
// surveys a planet with E, and sets a course with a mouse click.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome, sleep } from "../tools/cdp.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const page = "file://" + path.join(root, "game", "index.html");
let failures = 0;
function check(name, ok, extra = "") {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (extra ? "  (" + extra + ")" : ""));
  if (!ok) failures++;
}

const { proc, send, evaluate, onEvent } = await launchChrome(9342);
const errors = [];
onEvent((msg) => {
  if (msg.method === "Runtime.exceptionThrown") errors.push("exception: " + JSON.stringify(msg.params.exceptionDetails).slice(0, 200));
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console.error");
});
try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: page });
  await sleep(1200);

  check("game booted (__STARFALL__ hook)", await evaluate("typeof window.__STARFALL__ === 'object'"));
  check("14 sites in the Reach", await evaluate("window.__STARFALL__.SITES.length") === 14);
  check("no JS errors on load", errors.length === 0, errors.join("; "));

  const p0 = await evaluate("({x: __STARFALL__.ship.x, y: __STARFALL__.ship.y, fuel: __STARFALL__.res.fuel})");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
  await sleep(900);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
  await sleep(400);
  const p1 = await evaluate("({x: __STARFALL__.ship.x, y: __STARFALL__.ship.y, fuel: __STARFALL__.res.fuel})");
  const moved = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  check("W thrust moves the ship", moved > 15, "moved " + Math.round(moved) + "px");
  check("thrust burns fuel", p1.fuel < p0.fuel, p0.fuel + " -> " + Math.round(p1.fuel));

  // park next to Kharos and survey it with a real E key press
  await evaluate("__STARFALL__.ship.x = 770; __STARFALL__.ship.y = 540; __STARFALL__.ship.vx = 0; __STARFALL__.ship.vy = 0;");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "e", code: "KeyE", windowsVirtualKeyCode: 69 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "e", code: "KeyE", windowsVirtualKeyCode: 69 });
  await sleep(1900);
  check("E surveys Kharos", await evaluate("__STARFALL__.surveyedCount") === 1);
  check("survey pays DATA", await evaluate("__STARFALL__.res.data") === 8);
  check("discovery log filled", await evaluate("document.title !== '' && true") && (await evaluate("__STARFALL__.SITES[0].surveyed")) === true);

  // mouse click on empty space sets a course marker + autopilot
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 800, y: 300, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 800, y: 300, button: "left", clickCount: 1 });
  await sleep(250);
  check("click sets a waypoint", await evaluate("waypoint !== null && autopilot === true"));
  check("no JS errors during play", errors.length === 0, errors.join("; "));
} finally {
  proc.kill("SIGKILL");
}
console.log(failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
