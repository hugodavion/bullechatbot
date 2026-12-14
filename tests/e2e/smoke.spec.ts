import { expect, test } from "@playwright/test";

test("landing page renders with security headers, playground and no runtime errors", async ({
  page,
}) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (err) => pageErrors.push(err));

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  const headers = response?.headers() ?? {};
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["x-powered-by"]).toBeUndefined();

  await expect(
    page.getByRole("heading", { name: "Bulle", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Administration" }).first(),
  ).toBeVisible();

  // Interactive playground updates snippet and preview live
  await page.getByRole("button", { name: "Couleur Émeraude" }).click();
  await expect(page.locator("pre code").first()).toContainText(
    'data-primary-color="#0f766e"',
  );

  const welcomeInput = page.locator("#bulle-welcome-input");
  await welcomeInput.fill("Salut ! Besoin d'aide ?");
  await expect(page.getByText("Salut ! Besoin d'aide ?")).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("health endpoint returns ok status without leaking secrets", async ({
  request,
}) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.status).toBe("ok");
  expect(body.service).toBe("bulle-chatbot");
  expect(body.checks.adminAuthConfigured).toBe(true);
  expect(JSON.stringify(body)).not.toContain("e2e-test-admin-secret");
});

test("embeddable widget script is served with open CORS", async ({ request }) => {
  const response = await request.get("/widget/bulle.js");
  expect(response.status()).toBe(200);
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  expect(await response.text()).toContain("bulle");
});

test("admin page loads and rejects unauthenticated overview requests", async ({
  page,
  request,
}) => {
  const pageResponse = await page.goto("/admin");
  expect(pageResponse?.status()).toBe(200);
  await expect(page.locator("input[type='password']")).toBeVisible();

  const apiResponse = await request.get("/api/admin/overview");
  expect(apiResponse.status()).toBe(401);

  const ragResponse = await request.post("/api/admin/inspect-rag", {
    data: { siteKey: "demo", query: "tarifs" },
  });
  expect(ragResponse.status()).toBe(401);

  const exportResponse = await request.get("/api/admin/export?siteKey=demo&format=json");
  expect(exportResponse.status()).toBe(401);

  const docsResponse = await request.get("/api/admin/documents?siteKey=demo");
  expect(docsResponse.status()).toBe(401);
});

test("feedback endpoint rejects invalid payloads", async ({ request }) => {
  const response = await request.post("/api/feedback", {
    data: { siteKey: "demo", rating: "invalid" },
  });
  expect(response.status()).toBe(400);
});

test("1-click demo prompt opens widget, renders RAG sources, and sends feedback", async ({
  page,
}) => {
  const sourcesHeader = Buffer.from(
    JSON.stringify([
      { title: "Sécurité & Isolation", url: "https://example.com/securite" },
    ]),
    "utf-8"
  ).toString("base64");

  await page.route(/\/api\/(assist|q|chat)$/, async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Bulle-Sources": sourcesHeader,
        "Access-Control-Expose-Headers": "X-Bulle-Sources",
      },
      body: "Bulle isole chaque site par clé dédiée.",
    });
  });

  let feedbackPayload: { siteKey?: string; rating?: string } | null = null;
  await page.route("**/api/feedback", async (route) => {
    feedbackPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto("/");

  // Wait for widget script to register window.Bulle
  await page.waitForFunction(() => Boolean((window as unknown as { Bulle?: unknown }).Bulle));

  const demoButton = page.getByRole("button", {
    name: "Comment fonctionne le RAG hybride ?",
  });
  await expect(demoButton).toBeVisible();
  await demoButton.click();

  await expect(
    page.getByText("Bulle isole chaque site par clé dédiée.")
  ).toBeVisible();

  const sourceLink = page.getByRole("link", {
    name: /Sécurité & Isolation/,
  });
  await expect(sourceLink).toBeVisible();
  await expect(sourceLink).toHaveAttribute("href", "https://example.com/securite");

  const upButton = page.getByRole("button", { name: "Réponse utile" });
  await expect(upButton).toBeVisible();
  await upButton.click();

  await expect.poll(() => feedbackPayload?.rating).toBe("up");
});
