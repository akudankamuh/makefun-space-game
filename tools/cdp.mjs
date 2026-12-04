// cdp.mjs — minimal Chrome DevTools Protocol driver (Node built-ins only).
// Launches the local Chromium headless with remote debugging, connects to
// the page target over WebSocket, and exposes send/evaluate helpers.
import { spawn } from "node:child_process";
import fs from "node:fs";

const CHROME = process.env.CHROME_BIN || "/opt/meta-chromium/chrome";
const POLICY = "/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt";

export async function launchChrome(port) {
  const { createHash } = await import("node:crypto");
  const sha = createHash("sha256").update(fs.readFileSync(POLICY)).digest("hex");
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--user-data-dir=/tmp/starfall-chrome-" + port,
    "--remote-debugging-port=" + port, "--remote-debugging-address=127.0.0.1",
    "--hatch-webgl-allowed-domains-file=" + POLICY,
    "--hatch-webgl-allowed-domains-sha256=" + sha,
    "--window-size=1280,480",
    "about:blank",
  ], { stdio: "ignore" });
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
      target = list.find((t) => t.type === "page");
    } catch (e) { /* not up yet */ }
    if (!target) await new Promise((r) => setTimeout(r, 300));
  }
  if (!target) { proc.kill("SIGKILL"); throw new Error("chrome CDP target never appeared"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) {
      throw new Error("evaluate failed: " + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    }
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  return { proc, ws, send, evaluate, onEvent: (fn) => listeners.push(fn) };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
