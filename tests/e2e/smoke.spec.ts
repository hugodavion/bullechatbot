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
});
