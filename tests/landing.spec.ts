import { test, expect } from "@playwright/test";
test("public landing preview, FAQ, responsive menu and workspace entry", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Good knowledge/ }),
  ).toBeVisible();
  await expect(page.locator(".preview-live")).toContainText(
    "Live fixture snapshot",
  );
  await page
    .getByRole("button", { name: "Compute inspector", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "The smallest safe path to an answer." }),
  ).toBeVisible();
  await expect(page.locator(".preview-compute")).toContainText(
    "Illustrated processing flow",
  );
  await page
    .getByRole("button", { name: "Knowledge DNA", exact: true })
    .click();
  await expect(page.locator(".preview-fact").first()).toBeVisible();
  const faq = page
    .locator(".flow-faq-list details")
    .filter({ hasText: "Is the Prune integration live?" });
  await faq.locator("summary").click();
  await expect(faq).toHaveAttribute("open", "");
  await expect(faq.locator("p")).toContainText(
    "no verified Prune performance claim",
  );
  if (info.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(
      page.getByRole("navigation", { name: "Public navigation" }),
    ).toBeVisible();
  }
  await page
    .getByRole("navigation", { name: "Public navigation" })
    .getByRole("link", { name: "The platform", exact: true })
    .click();
  await expect(page.locator("#features")).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  await page.screenshot({
    path: `test-results/${info.project.name}-landing.png`,
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Explore the workbench", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByRole("heading", {
      name: "Collective intelligence, under control.",
    }),
  ).toBeVisible();
});
