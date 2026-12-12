import { mkdirSync, writeFileSync } from "node:fs";
import process from "node:process";
import { chromium } from "playwright-core";

const directory = new URL("../../docs/screenshots/", import.meta.url);
mkdirSync(directory, { recursive: true });
const results = [];
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
async function check(name, task) {
  try {
    await task();
    results.push({ name, status: "passed" });
  } catch (error) {
    results.push({ name, status: "failed", detail: error.message.split("\n")[0] });
  }
}
async function screenshot(name) {
  await page.screenshot({
    path: new URL(`${name}.png`, directory).pathname.slice(1),
    fullPage: false,
  });
}
const reports = {};
try {
  await check("Open Compare and step indicator", async () => {
    await page.goto("http://localhost:5174/");
    await page.getByRole("heading", { name: "Compare API contracts" }).waitFor();
    await page.getByLabel("Comparison steps").waitFor();
    await screenshot("01-compare-1440");
  });
  for (const [scenario, verdict] of [
    ["Breaking", "Breaking"],
    ["Risky", "Compatible with risks"],
    ["Safe", "Compatible"],
    ["Identical", "Identical"],
  ]) {
    await check(`${scenario} sample`, async () => {
      await page.goto("http://localhost:5174/");
      await page
        .getByRole("article")
        .filter({ has: page.getByRole("heading", { name: scenario, exact: true }) })
        .getByRole("button", { name: "Load and compare" })
        .click();
      await page.waitForURL(/\/comparisons\//, { timeout: 30000 });
      await page.getByText(`Verdict: ${verdict}`, { exact: true }).waitFor({ timeout: 30000 });
      reports[scenario] = page.url();
      await screenshot(`02-${scenario.toLowerCase()}-report`);
    });
  }
  await check("Breaking evidence and scope", async () => {
    if (!reports.Breaking) throw new Error("Breaking sample unavailable");
    await page.goto(reports.Breaking);
    await page.getByText(/This verdict covers only the rules/).waitFor();
    await page.getByRole("button", { name: /Show details for SD-B003/ }).click();
    await page
      .getByLabel("After value")
      .getByText(/tenantId/)
      .waitFor();
    await page.getByLabel("Before value").getByText("Absent in this version").waitFor();
    await page.locator('pre[aria-label="After value"]').scrollIntoViewIfNeeded();
    await screenshot("03-breaking-evidence");
    await page.getByRole("button", { name: "Close detail panel" }).click();
  });
  await check("Breaking and method filters plus search", async () => {
    await page.goto(reports.Breaking);
    await page.getByRole("button", { name: "Breaking", exact: true }).last().click();
    await page.getByLabel("Method").selectOption("GET");
    await page.getByLabel("Search messages and paths").fill("tenantId");
    await page.getByRole("button", { name: /Show details for SD-B003/ }).waitFor();
    await screenshot("06-filters");
  });
  await check("Markdown export", async () => {
    await page.goto(reports.Breaking);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download Markdown report" }).click(),
    ]);
    if (!download.suggestedFilename().endsWith(".md"))
      throw new Error("Unexpected download filename");
  });
  await check("Sheet keyboard close and focus return", async () => {
    await page.goto(reports.Breaking);
    const row = page.getByRole("button", { name: /Show details for SD-B003/ });
    await row.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Close detail panel" }).waitFor();
    await page.keyboard.press("Escape");
    if (!(await row.evaluate((element) => element === document.activeElement)))
      throw new Error("Focus did not return to row");
  });
  for (const width of [900, 768, 375]) {
    await check(`Compare loads at ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("http://localhost:5174/");
      await page.getByRole("heading", { name: "Compare API contracts" }).waitFor();
      await screenshot(`04-compare-${width}`);
    });
  }
  await check("History report links", async () => {
    await page.goto("http://localhost:5174/history");
    await page
      .getByRole("link", { name: /Open report/ })
      .first()
      .waitFor();
    await screenshot("05-history");
  });
  await check("History search and verdict filter", async () => {
    await page.getByLabel("Search API name").fill("orders");
    await page.getByLabel("Verdict").selectOption("Breaking");
    await page
      .getByRole("link", { name: /Open report/ })
      .first()
      .waitFor();
  });
  await check("Mobile drawer keyboard focus", async () => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto("http://localhost:5174/");
    const menu = page.getByRole("button", { name: "Menu" });
    await menu.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Navigation" }).waitFor();
    await page.keyboard.press("Escape");
    if (!(await menu.evaluate((element) => element === document.activeElement)))
      throw new Error("Focus did not return to menu");
  });
} finally {
  await browser.close();
  const report = [
    "# Browser verification (partial)",
    "",
    "Screenshots were captured from the running application against an isolated disposable test database.",
    "",
    ...results.map(
      (item) => `- ${item.name}: ${item.status}${item.detail ? ` — ${item.detail}` : ""}`,
    ),
    "",
    "The remaining V3 browser workflow, responsive layout review, keyboard-only flow, and legacy rerun have not been verified by this script.",
    "",
  ].join("\n");
  writeFileSync(new URL("../../docs/browser-verification.md", import.meta.url), report);
  console.log(report);
  if (results.some((item) => item.status === "failed")) process.exitCode = 1;
}
