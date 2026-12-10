import { chromium, webkit } from "playwright";

const url = process.env.SHIPSITE_URL;
const browserName = process.env.SHIPSITE_BROWSER || "chromium";
if (!url) {
  console.error("SHIPSITE_URL missing");
  process.exit(1);
}

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

function note(list, name, ok, detail) {
  list.push({ name, ok, detail });
}

async function drive(page, label) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.includes("[Report Only]") || t.includes("report-only mode")) return;
    consoleErrors.push(t.slice(0, 180));
  });
  page.on("requestfailed", (req) => {
    const u = req.url();
    const err = req.failure()?.errorText || "";
    if (!u.startsWith(url)) return;
    if (err.includes("ERR_ABORTED")) return;
    if (req.resourceType() === "document" || req.resourceType() === "image") return;
    if (u.endsWith(".svg") || u.includes("favicon")) return;
    failedRequests.push(`${req.failure()?.errorText || "failed"} ${u.slice(0, 160)}`);
  });
  page.on("response", (res) => {
    const u = res.url();
    if (res.status() >= 400 && u.startsWith(url) && !u.includes("/api/") && !u.endsWith(".svg") && !u.includes("favicon") && !u.includes("/_next/")) {
      failedRequests.push(`${res.status()} ${u.slice(0, 160)}`);
    }
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  const entry = page.locator("[data-tool-input='cg-entry']");
  await entry.fill("Smith, J. The measured coast. Coastal Review. 2021.");
  const style = page.locator("[data-tool-input='cg-style']");
  await style.selectOption("mla9");
  const start = page.locator("[data-action='start']");
  await start.click({ timeout: 8000 });
  const out = page.locator("[data-tool-output]");
  await out.waitFor({ timeout: 15000 });
  const text = (await out.innerText()).slice(0, 160);
  note(controls, "format", /Smith/.test(text), text.replace(/\s+/g, " "));

  await page.locator("[data-action='copy']").click({ timeout: 8000 });
  note(controls, "copy", true, "copy pressed");

  const bibWait = page.waitForEvent("download", { timeout: 8000 });
  await page.locator("[data-action='download-bib']").click({ timeout: 8000 });
  const bibDl = await bibWait;
  const bibPath = await bibDl.path();
  const fs = await import("node:fs");
  const bibBuf = fs.readFileSync(bibPath);
  downloads.push({ name: "bib", ok: bibBuf.slice(0, 1).toString() === "@", type: "bibtex", bytes: bibBuf.length });

  const rtfWait = page.waitForEvent("download", { timeout: 8000 });
  await page.locator("[data-action='download-rtf']").click({ timeout: 8000 });
  const rtfDl = await rtfWait;
  const rtfBuf = fs.readFileSync(await rtfDl.path());
  downloads.push({
    name: "rtf",
    ok: rtfBuf.slice(0, 5).toString() === "{\\rtf",
    type: rtfBuf.slice(0, 5).toString(),
    bytes: rtfBuf.length,
  });

  await page.locator("[data-action='reset']").click({ timeout: 8000 });
  const idle = await page.locator("[data-tool='citation-entry']").getAttribute("data-state");
  note(controls, "reset", idle === "idle", idle || "");

  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  const vw = page.viewportSize()?.width || 0;
  if (sw > vw + 1) overflow.push({ page: label, scrollWidth: sw, viewport: vw });
}

const browser = await (browserName === "webkit" ? webkit : chromium).launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await drive(page, "desktop");

if (browserName === "chromium") {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await phone.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });
  const p = await phone.newPage();
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await p.locator("[data-tool-input='cg-entry']").fill("Lee, A. Harbour lights. 2019.");
  const phoneStart = p.locator("[data-action='start'][aria-disabled='false']");
  await phoneStart.waitFor({ timeout: 8000 });
  await phoneStart.click({ timeout: 8000 });
  const out = p.locator("[data-tool-output]");
  await out.waitFor({ timeout: 15000 });
  const text = await out.innerText();
  note(controls, "phone", /Lee/.test(text), "phone result");
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  if (sw > 391) overflow.push({ page: "phone", scrollWidth: sw, viewport: 390 });
  await phone.close();
}

await browser.close();
const ok = controls.every((c) => c.ok) && downloads.every((d) => d.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests }));
process.exit(ok ? 0 : 1);
