import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 1050 },
  deviceScaleFactor: 1,
});
await page.goto("http://127.0.0.1:3000/workspace");
await page.locator(".provider-row").first().waitFor();
await page.screenshot({
  path: "test-results/preview-desktop.png",
  fullPage: true,
});
await browser.close();
