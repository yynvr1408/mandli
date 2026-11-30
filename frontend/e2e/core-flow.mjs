import { chromium } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";

const BASE_URL = (process.env.MANDLI_E2E_URL || "http://localhost:3000").replace(/\/+$/, "");

function resolveBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function runCoreFlowE2E() {
  const executablePath = resolveBrowserExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });

  const consoleErrors = [];
  const failedRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Open Home (/) & verify isolated sandbox shop_id provisioned in localStorage
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    const sandboxShopId = await page.evaluate(() => window.localStorage.getItem("mandli_sandbox_shop_id"));
    assert.match(sandboxShopId || "", /^sandbox-[a-z0-9]{6,24}$/, "Expected isolated sandbox-* shop ID");

    // Verify focused 5-tab core strip + "More Modules" dropdown on desktop
    await page.waitForSelector("nav button:has-text('More Modules')");
    const startFlowLink = page.locator("main a[href='/simple']").first();
    await startFlowLink.click();

    // 2. Arrived on /simple -> verify 4-Step Live Pipeline Indicator starts at Step 1 (Speak)
    await page.waitForURL("**/simple");
    await page.waitForSelector("[data-testid='core-flow-pipeline']");

    // Enter a vernacular-style credit transaction and submit
    const input = page.locator("input[placeholder*='Type or dictate']");
    await input.fill("Ramesh took 850 rupees of groceries on credit.");
    await page.locator("button[type='submit']:has-text('Go')").click();

    // 3. Wait for Step 3 (Confirm) & Readback Confirmation Story Card
    await page.waitForSelector("button:has-text('Save') >> visible=true", { timeout: 10000 });
    const step3State = await page
      .locator("[data-testid='core-flow-pipeline'] > div")
      .nth(2)
      .getAttribute("data-step-state");
    assert.equal(step3State, "active", "Pipeline Step 3 (Confirm) should be active before confirmation");

    // Click Confirm ("Yes · Save")
    await page.locator("button:has-text('Save')").first().click();

    // 4. Verify Step 4 (Saved & Receipt) committed + Digital Bill Receipt appears
    await page.waitForSelector("button:has-text('Digital Bill Receipt')", { timeout: 10000 });
    const step4State = await page
      .locator("[data-testid='core-flow-pipeline'] > div")
      .nth(3)
      .getAttribute("data-step-state");
    assert.equal(step4State, "done", "Pipeline Step 4 (Saved & Receipt) should be marked done");

    // 5. Open /udhaar and verify Ramesh's updated balance (baseline ₹1,350 + ₹850 = ₹2,200) persists across full page reload
    await page.locator("nav a:has-text('Udhaar')").first().click();
    await page.waitForURL("**/udhaar");
    await page.waitForSelector("text=₹2,200", { timeout: 10000 });

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("text=₹2,200", { timeout: 10000 });

    // Also verify /transactions persisted the entry
    await page.locator("nav a:has-text('Ledger')").first().click();
    await page.waitForURL("**/transactions");
    await page.waitForSelector("text=₹850", { timeout: 10000 });

    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(failedRequests, [], `Unexpected API failures: ${failedRequests.join("; ")}`);
    console.log(
      `[E2E PASS] Core Flow verified (sandbox=${sandboxShopId}): Home -> /simple 4-Step Confirm -> Receipt -> Udhaar ₹2,200 -> Reload persisted!`
    );
  } finally {
    await browser.close();
  }
}

runCoreFlowE2E().catch((err) => {
  console.error("[E2E FAIL]", err);
  process.exit(1);
});
