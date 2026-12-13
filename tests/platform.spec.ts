import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("hosted authentication failure opens the access form instead of reporting an offline server", async ({
  page,
}) => {
  await page.route("**/api/v2/bootstrap", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        detail: "Invalid or expired workspace credential",
      }),
    }),
  );
  await page.goto("/workspace");
  await expect(
    page.getByRole("heading", {
      name: "Connect to your organization workspace",
    }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Workspace access token (not a Prune key)"),
  ).toBeVisible();
  await expect(
    page.getByText("Start the FastAPI service", { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Open citizen guidance", exact: true }),
  ).toHaveAttribute("href", "/citizen");
});

test("service failure offers a retry without misdiagnosing missing authentication", async ({
  page,
}) => {
  await page.route("**/api/v2/bootstrap", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        detail: "Knowledge storage is temporarily unavailable",
      }),
    }),
  );
  await page.goto("/workspace");
  await expect(
    page.getByRole("heading", {
      name: "Workspace data is temporarily unavailable",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toBeVisible();
});

async function navigate(page: Page, name: string, mobile: boolean) {
  if (mobile)
    await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name, exact: true })
    .click();
}

test("hosted workspace credential is forwarded and cleared on reload", async ({
  page,
}) => {
  await page.route("**/api/v2/bootstrap", (route) => {
    if (
      route.request().headers()["authorization"] ===
      "Bearer synthetic-workspace-token"
    )
      return route.continue();
    return route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        detail: "Workspace credential required for verification",
      }),
    });
  });
  await page.goto("/workspace");
  await expect(page.locator('.error-box[role="alert"]')).toContainText(
    "Workspace credential required",
  );
  await page
    .getByLabel("Workspace access token (not a Prune key)", { exact: true })
    .fill("synthetic-workspace-token");
  await page
    .getByRole("button", { name: "Connect workspace", exact: true })
    .click();
  await expect(page.locator(".v2-stat").first()).toContainText("8");
  await page.reload();
  await expect(page.locator('.error-box[role="alert"]')).toContainText(
    "Workspace credential required",
  );
});

test("malformed workspace data fails safely and recovers", async ({ page }) => {
  await page.route("**/api/v2/bootstrap", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ atoms: {}, graph: { nodes: null } }),
    }),
  );
  await page.goto("/workspace");
  await expect(page.locator('.error-box[role="alert"]')).toContainText(
    "incomplete workspace data",
  );
  await expect(
    page.getByRole("heading", { name: "Workspace data is temporarily unavailable" }),
  ).toBeVisible();
  await page.unroute("**/api/v2/bootstrap");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByLabel("Active organization")).toBeEnabled();
  await expect(page.locator(".v2-stat").first()).toContainText("8");
});

test("primary entry pages have no automated accessibility violations", async ({
  page,
}) => {
  for (const path of ["/workspace", "/welcome", "/citizen"]) {
    await page.goto(path);
    await page.locator("h1").waitFor();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(result.violations, `${path} accessibility violations`).toEqual([]);
  }
});
test("planner, multilingual assembly, firewall, ledger, replay and zero-budget access", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  await page.goto("/workspace");
  await expect(
    page.getByRole("heading", {
      name: "Collective intelligence, under control.",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Active organization")).toBeEnabled();
  await navigate(page, "Compute inspector", mobile);
  await page
    .getByRole("button", { name: "Inspect request", exact: true })
    .click();
  await expect(page.locator(".v2-plan-summary h2")).toHaveText(
    "Deterministic response",
  );
  await expect(
    page.locator(".inspector-results .v2-table tbody tr"),
  ).toHaveCount(7);
  await page.getByRole("button", { name: "Execute safely" }).click();
  await expect(page.locator(".execution-result")).toContainText(
    "assembled without an LLM",
  );
  await expect(page.locator(".answer-component")).toContainText("No identity");
  await page.getByLabel("Inspector answer language").selectOption("ta");
  await page
    .getByRole("textbox", { name: "Request to inspect" })
    .fill("சமூக கற்றல் திட்டத்திற்கு தேவையான ஆவணங்கள் என்ன?");
  await page
    .getByRole("button", { name: "Inspect request", exact: true })
    .click();
  await expect(page.locator(".v2-plan-summary h2")).toHaveText(
    "Deterministic response",
  );
  await page.getByRole("button", { name: "Execute safely" }).click();
  await expect(page.locator(".answer-component h3")).toContainText("ஆவணங்கள்");
  await expect(page.locator(".execution-result")).not.toContainText(
    "canonical language shown",
  );
  await page.getByLabel("Inspector jurisdiction").selectOption("Tamil Nadu");
  await page
    .getByRole("button", { name: "Inspect request", exact: true })
    .click();
  await expect(page.locator(".v2-plan-summary h2")).toHaveText(
    "Human verification required",
  );
  await expect(page.locator(".firewall-check.rejected")).toHaveCount(1);
  await page.screenshot({
    path: `test-results/${info.project.name}-firewall.png`,
    fullPage: true,
  });
  await page.getByLabel("Inspector jurisdiction").selectOption("India");
  await page.getByLabel("Inspector answer language").selectOption("en");
  await page
    .getByRole("textbox", { name: "Request to inspect" })
    .fill("community learning programme documents and deadline");
  await page
    .getByRole("button", { name: "Inspect request", exact: true })
    .click();
  await expect(page.locator(".v2-plan-summary h2")).toHaveText(
    "Human verification required",
  );
  await expect(page.locator(".decomposition-line")).toContainText("deadline");
  await navigate(page, "Impact ledger", mobile);
  await expect(page.locator(".v2-table tbody tr").first()).toBeVisible();
  await expect(page.locator(".ledger-method")).toContainText(
    "does not establish a monetary saving",
  );
  await navigate(page, "Budget governance", mobile);
  await page.getByLabel("Spending cap (USD)", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Save allocation policy" }).click();
  await expect(page.getByRole("status")).toContainText("budget policy saved");
  await navigate(page, "Compute inspector", mobile);
  await page
    .getByRole("textbox", { name: "Request to inspect" })
    .fill("community guide documents");
  await page
    .getByRole("button", { name: "Inspect request", exact: true })
    .click();
  await expect(page.locator(".v2-plan-summary h2")).toHaveText(
    "Deterministic response",
  );
  await page.getByRole("button", { name: "Execute safely" }).click();
  await expect(page.locator(".execution-result")).toContainText(
    "assembled without an LLM",
  );
  await navigate(page, "Compute replay", mobile);
  await page
    .getByRole("checkbox", { name: "Cache firewall", exact: true })
    .check();
  await page.getByRole("button", { name: "Run compute replay" }).click();
  await expect(
    page.getByRole("heading", { name: "Reproducible experiment record" }),
  ).toBeVisible();
  await expect(page.locator(".replay-architectures>div")).toHaveCount(6);
  await expect(page.locator(".replay-analysis")).toContainText(
    "no firewall".replace("no ", "no "),
  );
  await expect(page.locator(".replay-evidence")).toContainText(
    "not evidence of citizens served",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  await page.screenshot({
    path: `test-results/${info.project.name}-replay.png`,
    fullPage: true,
  });
  await navigate(page, "Overview", mobile);
  await page.screenshot({
    path: `test-results/${info.project.name}-platform.png`,
    fullPage: true,
  });
});

test("source changes selectively invalidate facts, repair and share across organizations", async ({
  page,
  request,
}, info) => {
  const mobile = info.project.name === "mobile";
  const headers = { "X-Organization-ID": "org-community" };
  const bootstrap = await (
    await request.get("/api/v2/bootstrap", { headers })
  ).json();
  const original = bootstrap.documents.find(
    (document: { id: string }) => document.id === "doc-orientation",
  ).content;
  try {
    await page.goto("/workspace");
    await expect(page.getByLabel("Active organization")).toBeEnabled();
    await navigate(page, "Knowledge health", mobile);
    await page.getByLabel("Synthetic source content").fill(
      JSON.stringify(
        {
          ...original,
          description: `${original.description} Reviewed test revision.`,
        },
        null,
        2,
      ),
    );
    await page.getByRole("button", { name: "Update synthetic source" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Source version updated",
    );
    const changed = await (
      await request.get("/api/v2/bootstrap", { headers })
    ).json();
    expect(
      changed.atoms.find(
        (atom: { id: string }) => atom.id === "doc-orientation:description",
      ).status,
    ).toBe("stale");
    expect(
      changed.atoms.find(
        (atom: { id: string }) => atom.id === "doc-orientation:documents",
      ).status,
    ).toBe("active");
    await page
      .locator(".dependency-node")
      .filter({ hasText: "community-guide · description" })
      .click();
    await page.getByRole("button", { name: "Review affected fact" }).click();
    await expect(page.locator(".review-source")).toContainText(
      "Reviewed test revision.",
    );
    await page
      .getByRole("checkbox", { name: "I reviewed the current source" })
      .check();
    await page.getByRole("button", { name: "Approve reviewed fact" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Human review recorded",
    );
    await page.screenshot({
      path: `test-results/${info.project.name}-health.png`,
      fullPage: true,
    });
    await navigate(page, "Compute commons", mobile);
    await page
      .getByLabel("Choose a reviewed atom")
      .selectOption("doc-orientation:description");
    await page.getByRole("button", { name: "Submit contribution" }).click();
    await expect(page.getByRole("status")).toContainText("submitted");
    await page
      .locator(".contribution-queue>div")
      .filter({ hasText: "doc-orientation:description" })
      .filter({ hasText: "pending" })
      .last()
      .getByRole("button", { name: "Approve", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("approved");
    await page.getByLabel("Active organization").selectOption("org-learning");
    await expect(page.getByLabel("Active organization")).toBeEnabled();
    await expect(page.locator(".commons-atoms")).toContainText(
      "Reviewed test revision.",
    );
    await navigate(page, "Knowledge DNA", mobile);
    await expect(page.locator(".v2-table")).not.toContainText(
      "Private teaching",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
  } finally {
    await request.post("/api/v2/documents/doc-orientation/revise", {
      headers,
      data: { content: original },
    });
    await request.post("/api/v2/atoms/doc-orientation%3Adescription/verify", {
      headers,
      data: { approved: true },
    });
    await request.post("/api/v2/atoms/doc-orientation%3Adescription/sharing", {
      headers,
      data: { sharing: "public-shareable", approved: true },
    });
    await request.put("/api/v2/budget", {
      headers,
      data: {
        monthly_cap_usd: 10,
        per_request_limit_usd: 0.05,
        warning_threshold: 0.8,
        request_limit: 1000,
      },
    });
  }
});
