const { test, expect } = require("@playwright/test");
const { spawn } = require("node:child_process");
const http = require("node:http");

function waitForServer(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on("error", () => {
          if (Date.now() - started > timeoutMs) {
            reject(new Error("server not ready"));
            return;
          }
          setTimeout(tick, 100);
        });
    };
    tick();
  });
}

test.describe("Web UI i18n", () => {
  let proc;
  const port = Number(process.env.TEST_PORT || 3100);
  const baseUrl = `http://127.0.0.1:${port}`;
  const authToken = "testtoken";

  test.beforeAll(async () => {
    proc = spawn(
      "node",
      [
        "copilot-proxy.js",
        "--web",
        "--api",
        "--port",
        String(port),
        "--auth-token",
        authToken,
        "--shell",
        "--",
        "cat",
      ],
      {
        cwd: process.cwd(),
        stdio: "ignore",
      }
    );
    await waitForServer(`${baseUrl}/api/status`);
  });

  test.afterAll(() => {
    if (proc && !proc.killed) {
      proc.kill("SIGTERM");
    }
  });

  test("switches language and persists", async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => {
        sessionStorage.setItem(key, value);
      },
      ["copilot_proxy_token", authToken]
    );

    await page.goto(baseUrl);

    const langSelect = page.locator("#lang-select");
    const sendBtn = page.locator("#send");

    await expect(sendBtn).toHaveText(/送出|Send/);

    await langSelect.selectOption("en");
    await expect(sendBtn).toHaveText("Send");

    await page.reload();
    await expect(langSelect).toHaveValue("en");
    await expect(sendBtn).toHaveText("Send");

    await langSelect.selectOption("zh-TW");
    await expect(sendBtn).toHaveText("送出");
  });
});

test.describe("Web UI sessions", () => {
  let proc;
  const port = Number(process.env.TEST_PORT || 3101);
  const baseUrl = `http://127.0.0.1:${port}`;
  const authToken = "testtoken";

  test.beforeAll(async () => {
    proc = spawn(
      "node",
      [
        "copilot-proxy.js",
        "--web",
        "--api",
        "--port",
        String(port),
        "--auth-token",
        authToken,
        "--shell",
        "--",
        "cat",
      ],
      {
        cwd: process.cwd(),
        stdio: "ignore",
      }
    );
    await waitForServer(`${baseUrl}/api/status`);
  });

  test.afterAll(() => {
    if (proc && !proc.killed) {
      proc.kill("SIGTERM");
    }
  });

  test("create and close a tab", async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => {
        sessionStorage.setItem(key, value);
      },
      ["copilot_proxy_token", authToken]
    );
    await page.goto(baseUrl);

    const newTabBtn = page.locator("#xterm-new");
    const tabs = page.locator(".xterm-tab");

    await expect(tabs).toHaveCount(1);

    await newTabBtn.click();
    await page.fill("#session-name", "s2");
    await page.fill("#session-cmd", "cat");
    await page.click("#session-ok");

    await expect(tabs).toHaveCount(2);
    const secondTab = tabs.nth(1);
    await expect(secondTab).toContainText("s2");

    await secondTab.locator(".xterm-tab-close").click();
    await expect(tabs).toHaveCount(1);
  });

  test("switch tabs and show stopped state", async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => {
        sessionStorage.setItem(key, value);
      },
      ["copilot_proxy_token", authToken]
    );
    await page.goto(baseUrl);

    const newTabBtn = page.locator("#xterm-new");
    const tabs = page.locator(".xterm-tab");

    await expect(tabs).toHaveCount(1);

    await newTabBtn.click();
    await page.fill("#session-name", "s2");
    await page.fill("#session-cmd", "cat");
    await page.click("#session-ok");

    await expect(tabs).toHaveCount(2);
    const firstTab = tabs.nth(0);
    const secondTab = tabs.nth(1);

    await firstTab.click();
    await expect(firstTab).toHaveClass(/active/);
    await secondTab.click();
    await expect(secondTab).toHaveClass(/active/);

    await page.click("#term-container");
    await page.keyboard.press("Control+D");

    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      if (window.loadSessions) window.loadSessions();
    });

    await expect(secondTab).toHaveClass(/stopped/);
  });
});
