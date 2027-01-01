import { expect, test as base } from "@playwright/test";
import { createApiState, installApi } from "./support/api.js";

export const test = base.extend({
  api: [async ({ page }, use) => {
    const api = createApiState();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installApi(page, api);
    await use(api);
    expect(errors, "Unhandled browser errors").toEqual([]);
  }, { auto: true }],
});

export { expect } from "@playwright/test";
