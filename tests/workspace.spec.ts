import { test, expect } from "@playwright/test";
test("citizen guidance works when legacy metrics are restricted", async ({ page }) => {
  await page.route("**/api/metrics", route => route.fulfill({
    status: 503, contentType: "application/json",
    body: JSON.stringify({ detail: "Legacy administration is local-only." }),
  }));
  await page.goto("/citizen");
  await page.getByRole("textbox", { name: "Ask a welfare question" }).fill("Scholarships for students");
  await page.getByRole("button", { name: "Ask question", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your guidance" })).toBeVisible();
  await expect(page.getByText("Legacy administration is local-only.", { exact: true })).toHaveCount(0);
});

test("citizen guidance, eligibility, benchmark, and responsive navigation", async ({
  page,
}, testInfo) => {
  await page.goto("/citizen");
  await expect(
    page.getByRole("heading", { name: "Citizen workspace", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".demo-note")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Ask a welfare question" })
    .fill("Scholarships for students");
  await page.getByRole("button", { name: "Ask question", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your guidance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Read the official source" }),
  ).toHaveAttribute("href", "https://scholarships.gov.in/");
  const nav = async (name: string) => {
    if (testInfo.project.name === "mobile")
      await page.getByRole("button", { name: "Toggle navigation" }).click();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name, exact: true })
      .click();
  };
  await nav("Scheme explorer");
  await expect(page.locator(".scheme-card")).toHaveCount(5);
  await page.getByRole("textbox", { name: "Search schemes" }).fill("Pudhumai");
  await expect(page.locator(".scheme-card")).toHaveCount(1);
  await page.locator(".scheme-card").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await nav("Eligibility checker");
  await page.getByLabel("Choose a scheme").selectOption("nsp");
  await page.getByLabel("Are you currently a student?").selectOption("yes");
  await page.getByRole("button", { name: "Check my eligibility" }).click();
  await expect(
    page.getByText("Insufficient information", { exact: true }),
  ).toBeVisible();
  await nav("Benchmark lab");
  await page.getByRole("button", { name: "Run local evaluation" }).click();
  await expect(
    page.getByRole("heading", { name: "Local evaluation results" }),
  ).toBeVisible();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-benchmark.png`,
    fullPage: true,
  });
  await nav("Overview");
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-overview.png`,
    fullPage: true,
  });
});
