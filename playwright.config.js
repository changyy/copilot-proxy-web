const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./test",
  testMatch: ["**/*ui.spec.js"],
  timeout: 30_000,
  use: {
    headless: true,
  },
});
