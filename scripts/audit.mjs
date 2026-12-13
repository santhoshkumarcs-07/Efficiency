import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile, mkdir } from "node:fs/promises";
await mkdir("artifacts/validation", { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
await page.goto("http://127.0.0.1:3000/workspace");
await page.getByLabel("Active organization").isEnabled();
const report = [];
for (const view of [
  "Overview",
  "Compute inspector",
  "Knowledge DNA",
  "Knowledge health",
  "Compute commons",
  "Impact ledger",
  "Compute replay",
  "Budget governance",
]) {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: view, exact: true })
    .click();
  await page.locator(".v2-context-bar").waitFor();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  report.push({
    view,
    violations: result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes
        .map((n) => ({ target: n.target, summary: n.failureSummary }))
        .slice(0, 15),
    })),
  });
  await page.screenshot({
    path: `artifacts/validation/review-${view.toLowerCase().replaceAll(" ", "-")}.png`,
    fullPage: true,
  });
}
await page.goto("http://127.0.0.1:3000/welcome");
const welcome = await new AxeBuilder({ page })
  .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
  .analyze();
report.push({
  view: "Welcome",
  violations: welcome.violations.map((v) => ({
    id: v.id,
    nodes: v.nodes
      .map((n) => ({ target: n.target, summary: n.failureSummary }))
      .slice(0, 15),
  })),
});
await page.screenshot({
  path: "artifacts/validation/review-welcome.png",
  fullPage: true,
});
await writeFile(
  "artifacts/validation/accessibility.json",
  JSON.stringify(report, null, 2),
);
console.log(
  JSON.stringify(
    report.map((row) => ({
      view: row.view,
      violations: row.violations.map((issue) => ({
        id: issue.id,
        nodes: issue.nodes,
      })),
    })),
  ),
);
await browser.close();
