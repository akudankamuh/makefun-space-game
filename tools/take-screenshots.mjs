// take-screenshots.mjs — REAL renders of the game: headless Chromium loads
// game/index.html at 1280x480, one staged scene per shot, and the frame is
// captured with Page.captureScreenshot. A PIL pass then enforces the
// bounty's <=256 KiB cap (palette-quantize only if a raw PNG is over it).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome, sleep } from "./cdp.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const page = "file://" + path.join(root, "game", "index.html");
const shots = [
  { scene: "1", file: "starfall-1-first-survey.png" },
  { scene: "2", file: "starfall-2-gas-giant.png" },
  { scene: "3", file: "starfall-3-vesper-signal.png" },
];

const { proc, send } = await launchChrome(9341);
try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
  fs.mkdirSync(path.join(root, "screenshots"), { recursive: true });
  for (const s of shots) {
    await send("Page.navigate", { url: page + "?scene=" + s.scene });
    await sleep(2600); // let the staged scene settle; banner mid-life
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const tmp = "/tmp/" + s.file;
    fs.writeFileSync(tmp, Buffer.from(shot.result.data, "base64"));
    execFileSync("python3", [path.join(root, "tools", "fit-png.py"), tmp, path.join(root, "screenshots", s.file)]);
    const size = fs.statSync(path.join(root, "screenshots", s.file)).size;
    console.log(s.file, Math.round(size / 1024) + " KiB");
  }
} finally {
  proc.kill("SIGKILL");
}
console.log("done");
