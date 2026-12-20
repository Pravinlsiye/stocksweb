import { test as base } from "@playwright/test";
import { createApiState, installApi } from "./support/api.js";

export const test = base.extend({
  api: [async ({ page }, use) => {
    const api = createApiState();
    await installApi(page, api);
    await use(api);
  }, { auto: true }],
});

export { expect } from "@playwright/test";
