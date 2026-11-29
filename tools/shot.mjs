// Screenshot helper for Beacon Deals: drives headless Chrome over CDP, waits for
// window.__shotReady, then captures a JPEG (full page when fullPage is set).
// Usage: node shot.mjs <url> <out.jpg> [width] [height] [fullPage] [quality]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [url, out, wArg, hArg, fullArg, qArg] = process.argv.slice(2);
const width = Number(wArg || 1280);
const height = Number(hArg || 900);
const fullPage = fullArg === "full";
const quality = Number(qArg || 80);

const CHROME = process.env.HOME + "/.cache/ms-playwright/chromium-1148/chrome-linux/chrome";
const PORT = 19322 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/chrome-shot-profile-${PORT}`,
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (path) => {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("chrome devtools did not come up");
};

let ws;
try {
  const targets = await getJson("/json/list");
  const page = targets.find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, (msg) => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
  await send("Page.navigate", { url });
  // Wait for the app to signal it rendered (dynamic import included).
  let ready = false;
  for (let i = 0; i < 100; i++) {
    await sleep(200);
    const r = await send("Runtime.evaluate", { expression: "window.__shotReady === true ? document.querySelectorAll('#grid .card').length : -1", returnByValue: true });
    if (typeof r.result.value === "number" && r.result.value >= 0) { ready = r.result.value; break; }
  }
  if (ready === false) throw new Error("page never became ready");
  console.log(`cards rendered: ${ready}`);
  const shot = await send("Page.captureScreenshot", { format: "jpeg", quality, captureBeyondViewport: fullPage });
  writeFileSync(out, Buffer.from(shot.data, "base64"));
  console.log(`wrote ${out}`);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill("SIGKILL");
}
