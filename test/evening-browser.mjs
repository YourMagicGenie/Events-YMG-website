// Browser checks for the example evening (/evening, /it/serata) and its hand-over
// to the inquiry form. Called by browser-smoke.mjs.
import assert from "node:assert/strict";
import { resolve } from "node:path";

const locales = [
  { path: "/evening", home: "/", other: "/it/serata", link: "See how an evening could run, hour by hour", cta: "Ask about this evening",
    summary: "Rooftop evening, 60–100 guests, at the weekend, ending on the dance floor", timing: "A weekend evening", copied: "Link copied." },
  { path: "/it/serata", home: "/it/", other: "/evening", link: "Guarda come potrebbe svolgersi una serata, ora per ora", cta: "Parliamo di questa serata",
    summary: "Serata in terrazza, 60–100 ospiti, nel weekend, si finisce in pista", timing: "Una sera nel weekend", copied: "Link copiato." },
];

const fileName = path => path.replaceAll("/", "-").slice(1);

export async function checkEvening({ browser, baseUrl, widths, screenshotRoot }) {
  // The two languages' layouts are independent, so they load side by side.
  await Promise.all(locales.map(async ({ path }) => {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (/Content Security Policy/i.test(message.text())) errors.push(message.text()); });
      await page.goto(baseUrl + path, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped: [...document.querySelectorAll(".evening-options span, .evening-moment dd, .evening-moment h3, .evening-moment time, .evening-actions .btn")].filter(node => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display !== "inline").map(node => node.textContent),
        small: [...document.querySelectorAll(".evening-options span, .evening-actions .btn")].filter(node => node.getBoundingClientRect().height < 44).length,
      }));
      assert.deepEqual(layout, { overflow: 0, clipped: [], small: 0 }, `${path} at ${width}px`);
      assert.deepEqual(errors, [], `${path} at ${width}px has no script or policy errors`);
      await page.screenshot({ path: resolve(screenshotRoot, `${fileName(path)}-${width}px.png`), fullPage: true });
      await page.close();
    }
  }));

  // One at a time: these journeys share the browser's clipboard.
  for (const { path, home, other, link, cta, summary, timing, copied } of locales) {
    for (const width of [390, 1280]) {
      const label = `${path} journey at ${width}px`;
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      await page.goto(baseUrl + home, { waitUntil: "load" });
      await page.getByRole("link", { name: link }).click();
      await page.waitForURL(baseUrl + path);

      // Keyboard only: arrow keys change a choice, and the plan and link follow.
      const radio = value => page.locator(`input[value="${value}"]`);
      await radio("supper").focus();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      assert.ok(await radio("rooftop").isChecked(), `${label}: arrow keys move between formats`);
      await radio("60-100").check();
      await radio("dance").check();
      await radio("weekend").check();
      assert.equal(await page.locator("#evening-summary").textContent(), summary, label);
      assert.deepEqual(await page.locator(".evening-moment time").allTextContents(), ["16:00", "18:00", "18:30", "19:30", "21:30", "00:00"], label);
      assert.equal(new URL(page.url()).hash, "#rooftop.60-100.dance.weekend");
      assert.equal(await page.locator("#language-switch").getAttribute("href"), `${other}#rooftop.60-100.dance.weekend`, `${label}: the other language keeps the evening`);

      // Copying works where the browser allows it, and otherwise says what to do.
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseUrl });
      await page.locator("#evening-share").click();
      await page.waitForFunction(() => document.getElementById("evening-share-status").textContent);
      assert.ok((await page.locator("#evening-share-status").textContent()).startsWith(copied), label);
      const shared = await page.evaluate(() => navigator.clipboard.readText());
      const recipient = await context.newPage();
      await recipient.goto(shared, { waitUntil: "load" });
      assert.equal(await recipient.locator("#evening-summary").textContent(), summary, `${label}: a shared link opens the same evening`);
      await recipient.close();

      await page.getByRole("link", { name: cta }).click();
      await page.waitForURL(`${baseUrl}${home}#inquire`);
      const form = await page.evaluate(() => Object.fromEntries(new FormData(document.getElementById("brief"))));
      assert.deepEqual([form.intent, form.format, form.guests, form.timing], ["venue_partnership", "Rooftop evenings", "60–100", timing], label);
      assert.ok(form.idea.includes(summary.slice(1)), `${label}: ${form.idea}`);
      assert.deepEqual([form.name, form.email, form.business], ["", "", ""], `${label}: personal fields stay empty`);
      await page.evaluate(() => document.fonts.ready);
      const arrival = await page.evaluate(() => ({
        top: document.getElementById("inquire").getBoundingClientRect().top,
        focus: document.activeElement.id,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.ok(Math.abs(arrival.top) <= 120, `${label}: arrives at the form: ${JSON.stringify(arrival)}`);
      assert.equal(arrival.focus, "inquire", label);
      assert.equal(arrival.overflow, 0, label);
      await page.screenshot({ path: resolve(screenshotRoot, `${fileName(path)}-inquiry-${width}px.png`) });

      // Choosing another inquiry type later never overwrites the visitor's format.
      await page.locator("#intent").selectOption("corporate_event");
      assert.equal(await page.locator("#format").inputValue(), "Rooftop evenings", label);
      await page.locator(".evening-note a").click();
      await page.waitForURL(`${baseUrl}${path}#rooftop.60-100.dance.weekend`);
      assert.equal(await page.locator("#evening-summary").textContent(), summary, `${label}: the way back keeps the evening`);
      await context.close();
    }

    const broken = await browser.newPage();
    await broken.goto(`${baseUrl}${home}#evening=party.1.2.3`, { waitUntil: "load" });
    assert.equal(await broken.locator("#intent").inputValue(), "", `${home}: an unknown evening leaves the form alone`);
    assert.equal(await broken.locator(".evening-note").count(), 0);
    await broken.close();

    const plain = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const page = await plain.newPage();
    await page.goto(baseUrl + path, { waitUntil: "load" });
    assert.equal(await page.locator(".evening-moment").count(), 6, `${path}: the example reads without JavaScript`);
    assert.equal(await page.locator("#evening-choices").isVisible(), false, `${path}: choices that cannot work are hidden`);
    assert.equal(await page.locator("#evening-share").isVisible(), false);
    assert.equal(await page.getByRole("link", { name: cta }).getAttribute("href"), `${home}#inquire`);
    await plain.close();
  }
}
