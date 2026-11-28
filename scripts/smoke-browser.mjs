import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  server: { host: "127.0.0.1", port: 0 },
});
let browser;

try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, deviceScaleFactor: 3 });
  const messages = [];
  page.on("console", (message) => messages.push(message.text()));
  page.on("pageerror", (error) => messages.push(error.message));

  try {
    const url = new URL("example/", server.resolvedUrls.local[0]);
    await page.goto(url.href);
    const status = page.locator("#status");
    await status.filter({ hasText: "Preview ready" }).waitFor({ timeout: 90_000 });

    assert.equal(await page.evaluate(() => crossOriginIsolated), false);
    assert.equal(await page.locator("#viewport iframe").evaluate((frame) => frame.contentWindow.devicePixelRatio), 2);

    const editor = page.getByRole("textbox", { name: "QML source code" });
    const run = page.getByRole("button", { name: "Run", exact: true });
    const frame = page.frameLocator("#viewport iframe");
    const canvas = frame.locator("canvas").first();
    const surface = frame.locator(".qt-window-contents").first();

    await editor.fill(`import QtQuick
import org.kde.plasma.components 2.0 as Old
import org.kde.plasma.components 3.0 as Plasma
import org.kde.plasma.core 2.0 as Core

Rectangle {
    id: root
    color: Core.Theme.backgroundColor
    Old.Label { text: sddm.hostName }
    Plasma.Button { text: userModel.lastUser }

    MouseArea {
        anchors.fill: parent
        onClicked: sddm.login(userModel.lastUser, "", sessionModel.lastIndex)
    }
    Connections {
        target: sddm
        function onLoginFailed() { console.warn("QML_SMOKE_LOGIN_FAILED") }
    }
}`);
    await run.click();
    await status.filter({ hasText: "Preview ready" }).waitFor();
    await canvas.waitFor({ state: "visible" });
    await Promise.all([
      page.waitForEvent("console", { predicate: (message) => message.text().includes("QML_SMOKE_LOGIN_FAILED") }),
      surface.click(),
    ]);

    await editor.fill("import QtQuick\nRectangle { unknownProperty: true }");
    await run.click();
    await page.locator("#status[data-error]").waitFor();
    await page.locator("#diagnostics").waitFor();

    await editor.fill("import QtQuick\nRectangle { color: 'steelblue' }");
    await run.click();
    await status.filter({ hasText: "Preview ready" }).waitFor();
    console.log("Qt WebAssembly browser smoke test passed.");
  } catch (error) {
    console.error("Preview status:", await page.locator("#status").textContent({ timeout: 2000 }).catch(() => ""));
    console.error(messages.join("\n"));
    throw error;
  }
} finally {
  await browser?.close();
  await server.close();
}
