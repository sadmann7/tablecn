import { expect, test } from "@playwright/test";

test.skip(!process.env.CI, "The dev server renders these pages.");

for (const path of ["", "/radix", "/base", "/aria", "/ui-sdk"]) {
  test(`/bases${path} is missing from a normal build`, async ({ request }) => {
    const response = await request.get(`/bases${path}`, { maxRedirects: 0 });
    expect(response.status()).toBe(404);
  });
}
