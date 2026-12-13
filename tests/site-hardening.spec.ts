import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({
  baseURL: process.env.HARDENING_BASE_URL || "http://127.0.0.1:3000",
});

test("security headers, crawler files and social metadata", async ({
  page,
  request,
}) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["permissions-policy"]).toContain("microphone=(self)");
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain(
    "Sitemap: https://janashare-ai.vercel.app/sitemap.xml",
  );
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain(
    "https://janashare-ai.vercel.app/citizen",
  );
  expect(await sitemap.text()).not.toContain("/workspace");
  const image = await request.get("/social-preview.png");
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
  await page.goto("/");
  for (const property of ["og:title", "og:description", "og:image"]) {
    await expect(page.locator(`meta[property="${property}"]`)).toHaveAttribute(
      "content",
      /.+/,
    );
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://janashare-ai.vercel.app",
  );
  await page.goto("/citizen");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://janashare-ai.vercel.app/citizen",
  );
  await page.goto("/workspace");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test("CSP preserves interaction and preview keyboard access", async ({
  page,
}) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|violates.*directive/i.test(message.text()))
      violations.push(message.text());
  });
  await page.goto("/");
  const question = page
    .locator(".flow-faq-list details")
    .filter({ hasText: "What is JANASHARE AI?" });
  await question.locator("summary").click();
  await expect(question).toHaveAttribute("open", "");
  await page
    .getByRole("button", { name: "Compute inspector", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "The smallest safe path to an answer.",
      exact: true,
    }),
  ).toBeVisible();
  const preview = page.getByRole("region", {
    name: "Interactive platform preview",
    exact: true,
  });
  await preview.focus();
  await expect(preview).toBeFocused();
  const audit = await new AxeBuilder({ page })
    .withRules(["scrollable-region-focusable"])
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(violations).toEqual([]);
});
