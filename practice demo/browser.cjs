const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1390, height: 850 },
    });
    page.on("pageerror", (e) => console.log(e.message.slice(0, 200)));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    page.setDefaultTimeout(18000);
    await page.goto("http://127.0.0.1:4178");
    await page.waitForTimeout(1900);
    await page.screenshot({ path: "start.png" });
    await page.waitForSelector("#run:enabled");
    const code =
      "def twoSum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i";
    await page.evaluate((c) => monaco.editor.getModels()[0].setValue(c), code);
    const start = await page.evaluate(() =>
      localStorage.getItem("practice.start0"),
    );
    await page.reload();
    await page.waitForSelector("#run:enabled");
    assert.equal(
      await page.evaluate(() => localStorage.getItem("practice.start0")),
      start,
    );
    assert.equal(
      await page.evaluate(() => monaco.editor.getModels()[0].getValue()),
      code,
    );
    await page.click("#run");
    await page.waitForSelector("text=Examples passed");
    await page.click("#submit");
    await page.waitForSelector("text=Accepted");
    const time = await page.innerText("#clock");
    await page.waitForTimeout(1200);
    assert.equal(await page.innerText("#clock"), time);
    await page.screenshot({ path: "accepted.png" });
    await page.click("#history");
    assert.match(await page.innerText("article"), /10\/10/);
    page.once("dialog", (dialog) => dialog.accept());
    await page.click("#clock");
    assert.equal(await page.innerText("#clock"), "00:00:00");
    assert.ok(
      await page.evaluate(() =>
        monaco.editor.getModels()[0].getValue().includes("pass"),
      ),
    );
    await page.click("#next");
    await page.selectOption("select", "javascript");
    await page.evaluate(() =>
      monaco.editor
        .getModels()[0]
        .setValue("function longestConsecutive(nums) { return 0 }"),
    );
    await page.click("#submit");
    await page.waitForSelector("text=Wrong answer");
    await page.click("#list");
    await page.click('[data-id="2"]');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: "mobile.png", fullPage: true });
    console.log(
      "mobile width",
      await page.evaluate(() => document.documentElement.scrollWidth),
    );
    console.log("Browser checks passed");
  } finally {
    await browser.close();
  }
})();
