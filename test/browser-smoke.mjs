import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withEventsSecurityHeaders } from "../src/security-headers.js";
import { checkEvening } from "./evening-browser.mjs";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const siteRoot = resolve(projectRoot, "dist");
const screenshotRoot = resolve(projectRoot, "test-results/responsive");
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".pdf": "application/pdf",
  ".webp": "image/webp",
};

// #132: fallback statuses carry a plain, tappable mailto link with no prefilled data.
// #133: the visible format and the submitted format always agree.
async function formatState(page) {
  return page.evaluate(() => {
    const select = document.querySelector("#format");
    return { value: select.value, label: select.selectedOptions[0]?.textContent.trim(), sent: new FormData(document.querySelector("#brief")).get("format"), intent: document.querySelector("#intent").value };
  });
}

async function assertMailFallback(page, label) {
  const links = page.locator("#form-feedback a");
  assert.equal(await links.count(), 1, `${label}: the status has exactly one email link`);
  const link = links.first();
  assert.equal(await link.getAttribute("href"), "mailto:hello@ymgconsultingservices.com", `${label}: the link has no prefilled subject, body or visitor data`);
  assert.equal(await link.textContent(), "hello@ymgconsultingservices.com", `${label}: the link names the address`);
  assert.equal(await page.locator("#form-feedback").getAttribute("data-state"), "error", `${label}: the fallback is shown as a visible error`);
  assert.ok(await link.isVisible(), `${label}: the email link is visible beside the status`);
  await link.focus();
  assert.equal(await page.evaluate(() => document.activeElement?.matches("#form-feedback a")), true, `${label}: the email link takes keyboard focus`);
}

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    // Mirrors Cloudflare assets: "/privacy" serves privacy.html (the canonical URL has no extension).
    const relativePath = pathname.endsWith("/") ? `${pathname.slice(1)}index.html` : /\/[^./]+$/.test(pathname) ? `${pathname.slice(1)}.html` : pathname.slice(1);
    let filePath = resolve(siteRoot, relativePath);
    if (filePath !== siteRoot && !filePath.startsWith(`${siteRoot}${sep}`)) {
      response.writeHead(404).end("Not found");
      return;
    }
    let status = 200;
    let fileStat;
    try {
      fileStat = await stat(filePath);
      if (!fileStat.isFile()) throw new Error("Not a file");
    } catch {
      const notFoundPage = pathname === "/it" || pathname.startsWith("/it/") ? "it/404.html" : "404.html";
      filePath = resolve(siteRoot, notFoundPage);
      fileStat = await stat(filePath);
      status = 404;
    }
    if (!fileStat.isFile()) throw new Error("Not a file");
    const content = await readFile(filePath);
    const secured = withEventsSecurityHeaders(
      new Request(`http://127.0.0.1${request.url}`),
      new Response(content, {
        status,
        headers: {
          "content-type": mimeTypes[extname(filePath).toLowerCase()] ?? "application/octet-stream",
          "cache-control": "no-store",
        },
      }),
    );
    response.writeHead(secured.status, Object.fromEntries(secured.headers));
    response.end(content);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
  }
});

await rm(screenshotRoot, { recursive: true, force: true });
await mkdir(screenshotRoot, { recursive: true });
await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolveListen);
});

let browser;
try {
  const browserOptions = { headless: true };
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    browserOptions.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  browser = await chromium.launch(browserOptions);
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const fullMatrix = process.argv.includes("--full-matrix");
  const widths = fullMatrix
    ? [320, 360, 390, 430, 540, 541, 768, 850, 851, 1024, 1280, 1440, 1920]
    : [320, 768, 1440];
  const assetChecks = [
    ["/downloads/ymg-events-collaborazioni-location-it.pdf", "application/pdf"],
    ["/assets/favicon.svg", "image/svg+xml"],
    ["/assets/favicon-16.png", "image/png"],
    ["/assets/favicon-32.png", "image/png"],
    ["/assets/apple-touch-icon.png", "image/png"],
    ["/assets/social-card.png", "image/png"],
    ["/assets/social-card-it.png", "image/png"],
    ["/assets/fonts/dm-sans-latin.woff2", "font/woff2"],
    ["/assets/fonts/dm-sans-latin-ext.woff2", "font/woff2"],
    ["/assets/fonts/playfair-display-latin.woff2", "font/woff2"],
    ["/assets/fonts/playfair-display-latin-ext.woff2", "font/woff2"],
    ["/assets/fonts/playfair-display-italic-latin.woff2", "font/woff2"],
    ["/assets/fonts/playfair-display-italic-latin-ext.woff2", "font/woff2"],
  ];
  for (const [path, contentType] of assetChecks) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, `${path} is served by the local Events site`);
    assert.ok(response.headers.get("content-type").startsWith(contentType), `${path} has the correct content type`);
  }

  // Owner request (8 Dec 2026): each path's help line under the business field
  // stays on one line, so choosing a path never pushes the form down a row.
  const wrappedHelp = [];
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    for (const path of ["/", "/it/"]) {
      await page.goto(`${baseUrl}${path}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      for (const intentValue of ["venue_partnership", "corporate_event", "private_celebration"]) {
        await page.locator("#intent").selectOption(intentValue);
        const lines = await page.locator("#business-help").evaluate(help => help.getBoundingClientRect().width <= 1 ? 1 : Math.round(help.getBoundingClientRect().height / parseFloat(getComputedStyle(help).lineHeight)));
        if (lines !== 1) wrappedHelp.push(`${path} ${intentValue} at ${width}px: ${await page.locator("#business-help").textContent()}`);
      }
    }
    await context.close();
  }
  assert.deepEqual(wrappedHelp, [], "every business help line stays on one line");

  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route("https://fonts.googleapis.com/**", route => route.abort());
    await context.route("https://fonts.gstatic.com/**", route => route.abort());
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__eventsCspViolations = [];
      document.addEventListener("securitypolicyviolation", event => {
        window.__eventsCspViolations.push({ directive: event.violatedDirective, blockedURI: event.blockedURI });
      });
    });
    const externalFontRequests = [];
    page.on("request", request => {
      if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(request.url())) externalFontRequests.push(request.url());
    });
    const pageResponse = await page.goto(baseUrl, { waitUntil: "load" });
    const iconRendering = await page.evaluate(() => {
      const measure = selector => {
        const svg = document.querySelector(selector);
        const rect = svg?.getBoundingClientRect();
        return svg && rect ? {
          width: rect.width, height: rect.height,
          color: getComputedStyle(svg).color,
          parentColor: getComputedStyle(svg.parentElement).color,
          stroke: svg.querySelector("path").getAttribute("stroke"),
          ariaHidden: svg.getAttribute("aria-hidden"),
          focusable: svg.getAttribute("focusable"),
        } : null;
      };
      return {
        count: document.querySelectorAll("svg.ui-arrow").length,
        header: measure(".header-cta svg.ui-arrow"),
        hero: measure(".hero-actions svg.ui-arrow"),
        unicodeArrowText: document.body.textContent.includes("↗"),
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    assert.equal(iconRendering.count, 14, `${width}px EN retains all 14 decorative CTA arrow icons`);
    assert.equal(iconRendering.unicodeArrowText, false, `${width}px never asks iOS to render a Unicode arrow emoji`);
    for (const [label, icon] of [["header", iconRendering.header], ["hero", iconRendering.hero]]) {
      assert.ok(icon && icon.width >= 17 && icon.width <= 19 && icon.height >= 17 && icon.height <= 19,
        `${width}px ${label} arrow is the restrained 18px vector, not a large emoji: ${JSON.stringify(iconRendering)}`);
      assert.equal(icon.color, icon.parentColor, `${width}px ${label} arrow inherits its CTA color`);
      assert.equal(icon.stroke, "currentColor", `${width}px ${label} arrow uses color-inheriting SVG strokes`);
      assert.equal(icon.ariaHidden, "true");
      assert.equal(icon.focusable, "false");
    }
    assert.equal(pageResponse.status(), 200, `${width}px homepage responds successfully`);
    const inPageLinks = await page.evaluate(() => {
      const links = [...document.querySelectorAll('a[href^="#"]')].map(link => link.getAttribute("href"));
      return {
        allResolve: links.every(href => href === "#" || document.querySelector(href)),
        partners: Boolean(document.querySelector("#partners")),
        inquire: Boolean(document.querySelector("#inquire")),
      };
    });
    assert.ok(inPageLinks.allResolve, `${width}px in-page links resolve to their destinations`);
    assert.ok(inPageLinks.partners && inPageLinks.inquire, `${width}px retains the partnership and inquiry anchors`);
    const responseHeaders = await pageResponse.allHeaders();
    assert.ok(responseHeaders["content-security-policy"], `${width}px HTML response has a CSP`);
    assert.equal(responseHeaders["x-frame-options"], "DENY", `${width}px response cannot be framed`);
    assert.equal(responseHeaders["x-content-type-options"], "nosniff", `${width}px response disables MIME sniffing`);

    if (width === 320) {
      const loadedFonts = await page.evaluate(async () => {
        const [sans, serif, italic] = await Promise.all([
          document.fonts.load('600 16px "DM Sans"', "città Genova hospitality"),
          document.fonts.load('400 24px "Playfair Display"', "Elegance after hours"),
          document.fonts.load('italic 400 20px "Playfair Display"', "dopo il tramonto"),
        ]);
        return [...sans, ...serif, ...italic].map(face => ({ family: face.family, status: face.status }));
      });
      assert.ok(loadedFonts.some(face => face.family === "DM Sans" && face.status === "loaded"), "self-hosted variable sans font loads on the page");
      assert.ok(loadedFonts.some(face => face.family === "Playfair Display" && face.status === "loaded"), "self-hosted regular and italic display fonts load on the page");
    }
    assert.equal(externalFontRequests.length, 0, `${width}px page loads no Google Fonts stylesheet or font file`);

    // Control *painting*, not the surrounding 74px form-grid divs:
    // user noticed a ~2px native-select bevel despite equal DOM heights.
    if (width === 1280 || width === 1440) {
      await page.evaluate(async () => { await document.fonts.ready; });
      const paintedControls = await page.evaluate(() => {
        return ["business", "format", "guests", "timing"].map(id => {
          const node = document.getElementById(id);
          const bounds = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            id, top: bounds.top + scrollY, bottom: bounds.bottom + scrollY,
            height: bounds.height, appearance: style.appearance,
            boxSizing: style.boxSizing, paddingTop: style.paddingTop,
            paddingBottom: style.paddingBottom, lineHeight: style.lineHeight,
            borderTop: style.borderTopWidth, borderBottom: style.borderBottomWidth,
            backgroundImage: style.backgroundImage,
          };
        });
      });
      const first = paintedControls[0];
      for (const box of paintedControls) {
        assert.ok(Math.abs(box.height - 48) <= 0.25,
          `white 08G/08H/08I/08J boxes must paint full 48px at ${width}px: ${JSON.stringify(paintedControls)}`);
        assert.ok(Math.abs(box.top - first.top) <= 0.25 &&
          Math.abs(box.bottom - first.bottom) <= 0.25,
          `four white boxes must align their TOP and BOTTOM edges at ${width}px: ${JSON.stringify(paintedControls)}`);
        assert.equal(box.appearance, "none", `${box.id} uses the normalized non-beveled control appearance`);
        assert.equal(box.boxSizing, "border-box");
        assert.equal(box.lineHeight, "24px");
        assert.equal(box.paddingTop, "11px");
        assert.equal(box.paddingBottom, "11px");
        assert.equal(box.borderTop, "1px");
        assert.equal(box.borderBottom, "1px");
      }
      for (const id of ["format", "guests"]) {
        assert.notEqual(paintedControls.find(control => control.id === id).backgroundImage, "none",
          `${id} retains a visible dropdown chevron after native bevel removal`);
      }
    }

    // Measured owner request (#111): 1440px EN only.
    // The textarea increase must not shift the submit/Turnstile stack from
    // the previous document-coordinate targets.
    if (width === 1440) {
      await page.evaluate(async () => { await document.fonts.ready; });
      const formGeometry = await page.evaluate(() => {
        const rect = selector => {
          const b = document.querySelector(selector).getBoundingClientRect();
          return {
            x: b.x + window.scrollX, y: b.y + window.scrollY,
            w: b.width, h: b.height, bottom: b.bottom + window.scrollY,
            right: b.right + window.scrollX,
          };
        };
        const intent = document.querySelector("#intent");
        const intentStyle = getComputedStyle(intent);
        const idea = document.querySelector("#idea");
        const btn = document.querySelector("#submit-inquiry");
        const captcha = document.querySelector("#turnstile-widget");
        return {
          messageWrapper: rect("#idea-label"),
          // #134 added the offer summary and the 26 Nov change removed section 04; shift by the net move.
          layoutShift: document.querySelector(".partnerships").getBoundingClientRect().top + window.scrollY - 1885,
          intent: rect("#intent"), name: rect("#name"), email: rect("#email"),
          intentAppearance: intentStyle.appearance,
          intentChevron: intentStyle.backgroundImage,
          intentBorderTop: intentStyle.borderTopWidth,
          intentBorderBottom: intentStyle.borderBottomWidth,
          message: rect("#idea"), submit: rect("#submit-inquiry"),
          captcha: rect("#turnstile-widget"), inquiry: rect(".inquiry"),
          form: rect("#brief"),
          ideaMinHeight: getComputedStyle(idea).minHeight,
          submitGridColumn: getComputedStyle(btn).gridColumnStart,
          captchaGridColumn: getComputedStyle(captcha).gridColumnStart,
        };
      });
      assert.ok(Math.abs(formGeometry.intent.h - formGeometry.name.h) <= 0.25 &&
        Math.abs(formGeometry.intent.h - formGeometry.email.h) <= 0.25 &&
        Math.abs(formGeometry.intent.h - 48) <= 0.25,
        `08D actual select must match 08E/08F white control height: ${JSON.stringify(formGeometry)}`);
      assert.equal(formGeometry.intentAppearance, "none",
        "08D needs the same non-beveled painted border as its adjacent inputs");
      assert.ok(formGeometry.intentChevron.includes("select-chevron.svg"),
        "08D native select must retain the same-origin dropdown arrow");
      assert.equal(formGeometry.intentBorderTop, "1px");
      assert.equal(formGeometry.intentBorderBottom, "1px");
      assert.ok(Math.abs(formGeometry.message.h - 173) <= 1,
        `08L white write-in area must grow 33px from 140px to align with 08O: ${JSON.stringify(formGeometry)}`);
      assert.ok(Math.abs(formGeometry.message.bottom - formGeometry.submit.bottom) <= 1,
        `08L and 08O must finish at the same rendered document Y: ${JSON.stringify(formGeometry)}`);
      assert.ok(Math.abs(formGeometry.submit.x - 86.4) <= 2 &&
        Math.abs(formGeometry.submit.y - formGeometry.layoutShift - 3549) <= 4 &&
        Math.abs(formGeometry.submit.w - 293) <= 1 &&
        Math.abs(formGeometry.submit.h - 72) <= 1,
        `08O must occupy 08M's former X86/Y3549 slot as W293/H72: ${JSON.stringify(formGeometry)}`);
      assert.ok(Math.abs(formGeometry.captcha.x - 86.4) <= 2 &&
        Math.abs(formGeometry.captcha.y - formGeometry.layoutShift - 3634) <= 4 &&
        Math.abs(formGeometry.captcha.w - 320) <= 1,
        `08M must sit 85px below its former Y3549 position: ${JSON.stringify(formGeometry)}`);
      assert.ok(formGeometry.submit.bottom + 10 <= formGeometry.captcha.y &&
        formGeometry.submit.bottom + 17 >= formGeometry.captcha.y,
        `08M should be immediately below 08O, without overlap: ${JSON.stringify(formGeometry)}`);
      assert.ok(formGeometry.submit.right < formGeometry.message.x - 16 &&
        formGeometry.message.bottom + 10 < formGeometry.captcha.y,
        `the expanded 08L cannot collide with submit or Turnstile: ${JSON.stringify(formGeometry)}`);
      assert.ok(formGeometry.captcha.bottom < formGeometry.inquiry.bottom,
        `Turnstile must remain inside inquiry section without footer overlap: ${JSON.stringify(formGeometry)}`);
    }

    if (width === 1280) {
      await page.evaluate(async () => { await document.fonts.ready; });
      // 02B: the entire second English line, including "accident.", fits
      // the original headline width; no glyphs run into the photo.
      const headlineFit = await page.evaluate(() => {
        const heading = document.querySelector(".hero h1");
        const italic = heading.querySelector("em");
        const range = document.createRange();
        range.selectNodeContents(italic);
        return {
          lineFragments: range.getClientRects().length,
          textWidth: range.getBoundingClientRect().width,
          headlineWidth: heading.getBoundingClientRect().width,
          headlineHeight: heading.getBoundingClientRect().height,
        };
      });
      assert.equal(headlineFit.lineFragments, 1,
        `02B italic text should occupy one line at 1280px: ${JSON.stringify(headlineFit)}`);
      assert.ok(headlineFit.textWidth <= headlineFit.headlineWidth + 1,
        `02B full italic sentence must fit the 683px headline box: ${JSON.stringify(headlineFit)}`);
      assert.ok(Math.abs(headlineFit.headlineHeight - 263) <= 5,
        `02B should preserve the existing 263px box and following hero placements: ${JSON.stringify(headlineFit)}`);

      const heroPosition = await page.evaluate(() => {
        const bounds = selector => {
          const rect = document.querySelector(selector).getBoundingClientRect();
          return { x: rect.x + window.scrollX, y: rect.y + window.scrollY, width: rect.width, height: rect.height };
        };
        const paragraph = document.querySelector(".hero-copy > p");
        const paragraphHeight = paragraph.getBoundingClientRect().height;
        const paragraphLineHeight = Number.parseFloat(getComputedStyle(paragraph).lineHeight);
        return {
          wordmark: bounds("header .logo"),
          eyebrow: bounds(".hero .eyebrow"),
          headline: bounds(".hero h1"),
          description: bounds(".hero-copy > p"),
          caption: bounds(".hero .photo-note"),
          photo: bounds(".hero .hero-atmosphere"),
          hero: bounds(".hero"),
          inquiryButton: bounds(".hero-actions .btn"),
          audienceLine: bounds(".hero .geo"),
          offer: bounds(".offer-summary"),
          conceptsIntro: bounds(".concepts-intro"),
          concepts: bounds(".concepts"),
          conceptsEyebrow: bounds(".concepts > .eyebrow"),
          conceptsHeading: bounds(".concepts h2"),
          carouselControls: bounds(".deck-toolbar"),
          carouselArrows: bounds(".deck-actions"),
          carouselTrack: bounds("#concept-deck"),
          firstCard: bounds("#concept-deck .concept"),
          conceptsPaddingTop: parseFloat(getComputedStyle(document.querySelector(".concepts")).paddingTop),
          conceptsPaddingBottom: parseFloat(getComputedStyle(document.querySelector(".concepts")).paddingBottom),
          descriptionLines: Math.round(paragraphHeight / paragraphLineHeight),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          offerHeight: document.querySelector(".offer-summary")?.getBoundingClientRect().height || 0,
        };
      });
      // Sections after the #134 offer summary keep their approved rhythm, shifted by its height.
      const belowOffer = y => y - heroPosition.offerHeight;
      const expected = [
        ["01A Header wordmark", heroPosition.wordmark.y, 4],
        ["02A Hero eyebrow", heroPosition.eyebrow.y, 121],
        ["02B Hero headline", heroPosition.headline.y, 144],
        ["02C Hero description", heroPosition.description.y, 439],
        ["02G Hero photo caption", heroPosition.caption.y, 605],
        ["02F Photo top", heroPosition.photo.y, 90],
        ["02F Photo height", heroPosition.photo.height, 610],
        ["02 Hero height", heroPosition.hero.height, 610],
        ["02D Hero inquiry", heroPosition.inquiryButton.y, 526],
        ["02E Audience line", heroPosition.audienceLine.y, 602],
        // 26 Nov 2026: section 04 was removed, so 05 starts where 04 used to (Y754 below the offer).
        ["05 Concepts start", belowOffer(heroPosition.concepts.y), 754],
        ["05 Concepts height", heroPosition.concepts.height, 806],
        ["05A Eyebrow", belowOffer(heroPosition.conceptsEyebrow.y), 778],
        ["05B Heading", belowOffer(heroPosition.conceptsHeading.y), 836],
        ["05B2 Specialization copy", belowOffer(heroPosition.conceptsIntro.y), 810],
        ["05C Carousel controls", belowOffer(heroPosition.carouselControls.y), 909],
        ["05C Carousel X", heroPosition.carouselControls.x, 1093],
        ["05C Carousel width", heroPosition.carouselControls.width, 110],
        ["05D Carousel track", belowOffer(heroPosition.carouselTrack.y), 963],
      ];
      for (const [label, actual, target] of expected) {
        assert.ok(Math.abs(actual - target) <= 5,
          `${label} 1280px should reach Y≈${target}±5px; actual=${actual}: ${JSON.stringify(heroPosition)}`);
      }
      assert.ok(Math.abs(heroPosition.offer.y + heroPosition.offer.height - heroPosition.concepts.y) <= 1,
        `the offer summary and 05 should meet precisely: ${JSON.stringify(heroPosition)}`);
      assert.ok(Math.abs(heroPosition.photo.y + heroPosition.photo.height - 700) <= 2,
        `02F must end at Y700: ${JSON.stringify(heroPosition)}`);
      assert.ok(Math.abs(heroPosition.carouselControls.x + heroPosition.carouselControls.width -
        (heroPosition.carouselTrack.x + heroPosition.carouselTrack.width)) <= 2,
        `05C right edge must align with 05D after +14px: ${JSON.stringify(heroPosition)}`);
      assert.ok(heroPosition.conceptsIntro.x >= heroPosition.conceptsHeading.x + heroPosition.conceptsHeading.width,
        `05B2 specialization copy sits beside the 05B heading: ${JSON.stringify(heroPosition)}`);
      assert.ok(Math.abs(heroPosition.conceptsPaddingTop - 24) <= 1 && Math.abs(heroPosition.conceptsPaddingBottom - 40) <= 1,
        `05 keeps its 24px top padding and ends 40px after the track: ${JSON.stringify(heroPosition)}`);
      assert.ok(Math.abs(heroPosition.carouselTrack.y - heroPosition.firstCard.y) <= 6,
        `05D child cards move with parent track: ${JSON.stringify(heroPosition)}`);
      assert.ok(Math.abs(heroPosition.concepts.y + heroPosition.concepts.height -
        (heroPosition.carouselTrack.y + heroPosition.carouselTrack.height) - 40) <= 5,
        `05 section must end 40px after carousel track: ${JSON.stringify(heroPosition)}`);
      assert.ok(heroPosition.conceptsIntro.y >= heroPosition.conceptsEyebrow.y + heroPosition.conceptsEyebrow.height,
        `05B2 copy must clear the 05A eyebrow: ${JSON.stringify(heroPosition)}`);
      assert.ok(heroPosition.carouselControls.y >= heroPosition.conceptsIntro.y + heroPosition.conceptsIntro.height &&
        heroPosition.carouselControls.y >= heroPosition.conceptsHeading.y + heroPosition.conceptsHeading.height,
        `05C controls cannot obstruct the heading or its copy: ${JSON.stringify(heroPosition)}`);
      assert.equal(heroPosition.descriptionLines, 2,
        `02C should occupy precisely two lines at 1280px: ${JSON.stringify(heroPosition)}`);
      assert.ok(heroPosition.description.width >= 600,
        `02C should use the wider available text column: ${JSON.stringify(heroPosition)}`);
      assert.ok(heroPosition.overflow <= 0,
        `1280px hero calibration must not cause overflow: ${JSON.stringify(heroPosition)}`);
    }

    if (width === 1280) {
      const compact = await page.evaluate(() => {
        const rect = selector => { const b = document.querySelector(selector).getBoundingClientRect();
          return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height, bottom: b.bottom + scrollY }; };
        const partnerships = document.querySelector(".partnerships");
        const inquiry = document.querySelector(".inquiry");
        const footer = document.querySelector(".site-footer");
        const businessHelp = document.querySelector("#business-help");
        const header = document.querySelector(".inquiry h2");
        const partLast = document.querySelector(".partnership:last-child");
        return {
          partnership: rect(".partnerships"), partnershipLast: rect(".partnership:last-child"),
          partnershipPoints: rect(".partnerships > div:nth-child(2)"),
          partnershipLastPaddingBottom: parseFloat(getComputedStyle(partLast).paddingBottom),
          founder: rect(".about"),
          partnershipPadding: [parseFloat(getComputedStyle(partnerships).paddingTop),parseFloat(getComputedStyle(partnerships).paddingBottom)],
          partnershipLastBorder: getComputedStyle(partLast).borderBottomWidth,
          inquiry: rect(".inquiry"), inquiryHeading: rect(".inquiry h2"),
          headingText: header.textContent, headingLineHeight: parseFloat(getComputedStyle(header).lineHeight),
          inquiryPaddingTop: parseFloat(getComputedStyle(inquiry).paddingTop),
          intent: rect("#brief .form-grid > div:nth-child(1)"),
          name: rect("#brief .form-grid > div:nth-child(2)"),
          business: rect("#brief .form-grid > div:nth-child(4)"),
          format: rect("#brief .form-grid > div:nth-child(5)"),
          guests: rect("#brief .form-grid > div:nth-child(6)"),
          timing: rect("#brief .form-grid > div:nth-child(7)"),
          budget: rect("#brief .form-grid > div:nth-child(8)"),
          message: rect("#brief .form-grid > div:nth-child(9)"),
          controls: Object.fromEntries(["intent","name","business","format","guests","timing","budget","idea"].map(id => [
            id, rect("#" + id)
          ])),
          founderTextPadding: parseFloat(getComputedStyle(document.querySelector(".about > div:nth-child(2)")).paddingTop),
          // Net move from #134's offer summary and the 26 Nov removal of section 04.
          layoutShift: document.querySelector(".partnerships").getBoundingClientRect().top + window.scrollY - 1653,
          founderBiography: rect(".founder-bio"),
          founderSignature: rect(".about .signature"),
          founderParagraphs: [...document.querySelectorAll(".founder-bio p")].map(p => p.textContent),
          helpText: businessHelp.textContent, helpVisuallyClipped: getComputedStyle(businessHelp).clipPath,
          captcha: rect("#turnstile-widget"), status: rect("#form-feedback"),
          statusState: document.querySelector("#form-feedback").dataset.state || "",
          statusPosition: getComputedStyle(document.querySelector("#form-feedback")).position,
          statusBackground: getComputedStyle(document.querySelector("#form-feedback")).backgroundColor,
          statusBorder: parseFloat(getComputedStyle(document.querySelector("#form-feedback")).borderLeftWidth),
          statusShadow: getComputedStyle(document.querySelector("#form-feedback")).boxShadow,
          submit: rect("#submit-inquiry"),
          footer: rect(".site-footer"), footerIdentity: rect(".footer-identity"),
          footerLogo: rect(".footer-identity .logo"), footerTagline: rect(".footer-tagline"),
          footerPaddingTop:parseFloat(getComputedStyle(footer).paddingTop),
          footerEmail:rect(".footer-contact"), footerLinkCount:document.querySelectorAll(".footer-cta").length,
        };
      });
      assert.ok(Math.abs(compact.partnershipPadding[0] - 39) <= 1, JSON.stringify(compact));
      assert.ok(Math.abs(compact.partnershipPadding[1] - 11) <= 1, JSON.stringify(compact));
      assert.equal(compact.partnershipLastBorder, "0px", "06F3 final underline removed");
      assert.equal(compact.partnershipLastPaddingBottom, 0, "06F3 has no bottom padding");
      assert.ok(Math.abs(compact.partnershipPoints.bottom - compact.partnershipLast.bottom) <= 1,
        `06F list must finish at the last point\u0027s bottom: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.partnership.bottom - compact.layoutShift - 2099) <= 5,
        `06 should end 40px earlier than its previous Y2139 baseline: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.founder.y - compact.partnership.bottom) <= 1,
        `07 must follow the shorter partnership section naturally: ${JSON.stringify(compact)}`);
      assert.equal(compact.headingText, "Tell us what you\u0027re planning");
      assert.ok(compact.inquiryHeading.h <= compact.headingLineHeight + 3, `08B heading must occupy one line: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.inquiryPaddingTop - 41.2) <= 2, `08 top padding -10px: ${JSON.stringify(compact)}`);
      assert.equal(compact.helpText, "", "08G redundant business prompt is removed");
      assert.equal(compact.helpVisuallyClipped, "inset(50%)", "conditional helper remains accessible but does not occupy layout");
      for (const id of ["business", "format", "guests"]) {
        assert.ok(Math.abs(compact[id].h - 74) <= 2, `08G/08H/08I fields equal 74px: ${JSON.stringify(compact)}`);
      }
      for (const [label, current, peer] of [
        ["08D inquiry type", compact.intent, compact.name],
        ["08G business", compact.business, compact.guests],
        ["08J timing", compact.timing, compact.guests],
        ["08L message", compact.message, compact.budget],
      ]) {
        assert.ok(Math.abs(current.h - peer.h) <= 2,
          `${label} wrapper must match its reference field height: ${JSON.stringify(compact)}`);
      }
      for (const id of ["intent","business","timing","idea"]) {
        assert.ok(Math.abs(compact.controls[id].h - compact.controls.name.h) <= 2,
          `${id} text control must match name input height: ${JSON.stringify(compact.controls)}`);
      }
      assert.ok(Math.abs(compact.founderTextPadding - 176) <= 0.25,
        `07D/07E column padding must be the prior 180px minus 4px at width 1280: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.founderBiography.y - compact.layoutShift - 2327) <= 2,
        `07D biography must move 4px upward from browser-measured Y2331 without changing neighboring sections: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.controls.business.h - compact.controls.guests.h) <= 0.25 &&
        Math.abs(compact.controls.timing.h - compact.controls.format.h) <= 0.25 &&
        Math.abs(compact.controls.guests.h - compact.controls.format.h) <= 0.25,
        `08G, 08H, 08I and 08J actual white controls have identical heights: ${JSON.stringify(compact.controls)}`);
      assert.equal(compact.founderParagraphs.length, 2, "07D founder bio is two paragraphs");
      assert.ok(compact.founderSignature.y >= compact.founderBiography.bottom + 1,
        `07E signature flows beneath the expanded biography: ${JSON.stringify(compact)}`);
      assert.ok(Math.abs(compact.inquiry.bottom - compact.submit.bottom - 40) <= 4,
        `08 bottom should have 40px below 08O: ${JSON.stringify(compact)}`);
      if (compact.statusState === "error" || compact.statusState === "success") {
        assert.ok(compact.status.h >= 16, "real errors/success must remain readable");
        assert.equal(compact.statusBackground, "rgba(0, 0, 0, 0)", "no colored 08N box");
        assert.equal(compact.statusBorder, 0, "no 08N box border");
        assert.equal(compact.statusShadow, "none", "no floating 08N notification shadow");
      } else {
        assert.ok(compact.status.w <= 2 && compact.status.h <= 2,
          "neutral 08N has no visual footprint at EN 1280px");
      }
      assert.ok(Math.abs(compact.footerIdentity.w - 300) <= 1 && Math.abs(compact.footerIdentity.h - 70) <= 1,
        `09A needs W300 H70: ${JSON.stringify(compact)}`);
      assert.ok(compact.footerLogo.y >= compact.footerIdentity.y - 1 &&
        compact.footerLogo.bottom <= compact.footerIdentity.bottom + 1,
        `footer wordmark must fit its 70px identity: ${JSON.stringify(compact)}`);
      assert.ok(compact.footerTagline.y >= compact.footerLogo.bottom - 1 &&
        compact.footerTagline.bottom <= compact.footerIdentity.bottom + 1 &&
        compact.footerTagline.w <= compact.footerIdentity.w + 1,
        `footer full tagline must remain visible inside W300 H70: ${JSON.stringify(compact)}`);
      assert.equal(compact.footerLinkCount, 0, "09C redundant English footer inquiry link removed");
      assert.equal(await page.locator(".footer-tagline").textContent(), "Venue partnerships & event production",
        "09A identity drops location suffix without removing the legal strip address");
      assert.ok(Math.abs(compact.footerPaddingTop - 18) <= 1, "09 top padding reduced by 5px");
      assert.ok(compact.footerEmail.x >= 700, "09B aligned to the right without 09C");
      assert.ok(compact.budget.y < compact.captcha.y && compact.message.y < compact.captcha.y,
        "08K/08L precede the compact CAPTCHA/submit row without overlap");
    }

    const metrics = await page.evaluate(() => {
      const logo = document.querySelector(".logo");
      const subtitle = logo.querySelector("small");
      const wordmarkRange = document.createRange();
      const finalWordmarkNode = subtitle.previousSibling;
      wordmarkRange.setStart(logo.firstChild, 0);
      wordmarkRange.setEnd(finalWordmarkNode, finalWordmarkNode.textContent.length);
      const wordmark = wordmarkRange.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        logoRight: logo.getBoundingClientRect().right,
        actionsLeft: document.querySelector(".header-actions").getBoundingClientRect().left,
        subtitleTop: subtitle.getBoundingClientRect().top,
        wordmarkBottom: wordmark.bottom,
        removedSections: document.querySelectorAll(".process, .offer-faq, .faq-item, .offer-item").length,
        partnershipTitleLines: (() => {
          const line = document.querySelector(".partnerships h2 em");
          return Math.round(line.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(line).lineHeight));
        })(),
      };
    });
    assert.ok(metrics.documentWidth <= metrics.viewportWidth, `${width}px has no horizontal document overflow: ${JSON.stringify(metrics)}`);
    assert.ok(metrics.logoRight <= metrics.actionsLeft + 0.5, `${width}px logo and inquiry controls do not collide: ${JSON.stringify(metrics)}`);
    assert.ok(metrics.subtitleTop >= metrics.wordmarkBottom - 1, `${width}px brand subtitle remains legible below the wordmark: ${JSON.stringify(metrics)}`);
    assert.equal(metrics.removedSections, 0, `${width}px no longer repeats the process, offer grid or FAQ`);
    if (width > 400) assert.equal(metrics.partnershipTitleLines, 1, `${width}px keeps “Tailored to your night.” on one line: ${JSON.stringify(metrics)}`);

    if (width === 1280 || width === 1440) {
      const desktopGutters = await page.evaluate(() => {
        const columns = selector => {
          const section = document.querySelector(selector);
          const [first, second] = [...section.children].slice(0, 2).map(element => element.getBoundingClientRect());
          return { gap: second.left - first.right, firstWidth: first.width, secondWidth: second.width, topDifference: Math.abs(first.top - second.top) };
        };
        return {
          partnership: columns(".partnerships"),
          adjacent: [columns(".concepts .heading-row").gap, columns(".about").gap],
        };
      });
      assert.ok(desktopGutters.partnership.gap >= 0 && desktopGutters.partnership.gap <= width * 0.07,
        `${width}px partnership columns have a compact, positive center gutter: ${JSON.stringify(desktopGutters)}`);
      assert.ok(desktopGutters.partnership.firstWidth >= width * 0.3,
        `${width}px partnership copy has enough width: ${JSON.stringify(desktopGutters)}`);
      assert.ok(desktopGutters.partnership.secondWidth >= width * 0.35,
        `${width}px partnership details have enough width: ${JSON.stringify(desktopGutters)}`);
      assert.ok(desktopGutters.partnership.topDifference <= 1,
        `${width}px partnership columns align at the top: ${JSON.stringify(desktopGutters)}`);
      assert.ok(desktopGutters.adjacent.every(gap => gap >= 0 && gap <= width * 0.12),
        `${width}px neighboring sections keep intentional, bounded gutters: ${JSON.stringify(desktopGutters)}`);
    }

    const layoutRhythm = await page.evaluate(() => {
      const inquiry = document.querySelector(".inquiry");
      const title = inquiry.querySelector("h2").getBoundingClientRect();
      const form = document.querySelector("#brief").getBoundingClientRect();
      const layout = getComputedStyle(inquiry);
      return {
        formLeft: form.left,
        formWidth: form.width,
        sectionInnerWidth: inquiry.clientWidth - parseFloat(layout.paddingLeft) - parseFloat(layout.paddingRight),
        titleLeft: title.left,
        columns: getComputedStyle(document.querySelector(".form-grid")).gridTemplateColumns.split(" ").length,
        topSpace: parseFloat(layout.paddingTop),
        bottomSpace: parseFloat(layout.paddingBottom),
      };
    });
    if (width > 850) {
      assert.ok(Math.abs(layoutRhythm.formLeft - layoutRhythm.titleLeft) <= 1,
        `${width}px inquiry content starts at the same horizontal gutter: ${JSON.stringify(layoutRhythm)}`);
      assert.ok(layoutRhythm.formWidth >= layoutRhythm.sectionInnerWidth - 3,
        `${width}px form uses the former empty desktop column: ${JSON.stringify(layoutRhythm)}`);
      assert.equal(layoutRhythm.columns, width > 1250 ? 4 : 2,
        `${width}px field grid balances desktop space: ${JSON.stringify(layoutRhythm)}`);
      if (width === 1280) {
        assert.ok(Math.abs(layoutRhythm.topSpace - 41.2) <= 2 && Math.abs(layoutRhythm.bottomSpace - 14) <= 2,
          `1280px uses explicit top -10px and 40px clearance below the raised submit button: ${JSON.stringify(layoutRhythm)}`);
      } else {
        assert.ok(Math.abs(layoutRhythm.topSpace - layoutRhythm.bottomSpace) <= 2,
          `${width}px inquiry section retains balanced padding: ${JSON.stringify(layoutRhythm)}`);
      }
    }
    if (width <= 540) assert.equal(layoutRhythm.columns, 1, `${width}px retains single-column form controls`);

    const portrait = page.locator(".founder-portrait");
    await portrait.scrollIntoViewIfNeeded();
    await portrait.evaluate(image => image.decode());
    assert.ok(await portrait.evaluate(image => image.naturalWidth > 0 && image.getBoundingClientRect().width <= innerWidth), `${width}px authentic founder portrait loads without overflow`);

    const download = page.locator(".partnership-download");
    assert.equal(await download.getAttribute("hreflang"), "en");
    assert.equal(await download.getAttribute("href"), "/downloads/ymg-events-venue-partnerships-en.pdf");
    const downloadLayout = await page.evaluate(() => {
      const pdf = document.querySelector(".partnership-download").getBoundingClientRect();
      const cta = document.querySelector('.partnership-actions [data-inquiry-intent="venue_partnership"]').getBoundingClientRect();
      return { pdfHeight: pdf.height, sameRow: Math.abs(pdf.top - cta.top) < 2, pdfFirst: pdf.right <= cta.left + 0.5, stacked: pdf.bottom <= cta.top + 0.5 };
    });
    assert.ok(downloadLayout.pdfHeight >= 44, `${width}px PDF link has a comfortable target`);
    assert.ok((downloadLayout.sameRow && downloadLayout.pdfFirst) || downloadLayout.stacked, `${width}px places the PDF before the partnership CTA: ${JSON.stringify(downloadLayout)}`);

    const typeScale = await page.evaluate(() => {
      const size = selector => Number.parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
      return [
        ["body copy", size("body"), 15],
        ["supporting copy", size(".concepts-intro"), 14],
        ["concept description", size(".concept p"), 14],
        ["concept number", size(".concept small"), 11],
        ["form label", size("label"), 13],
        ["eyebrow", size(".eyebrow"), 11],
        ["brand subtitle", size(".logo small"), 10],
        ["footer copy", size("footer p"), 12],
        ["bottom line copy", size(".site-note p"), 12],
      ];
    });
    for (const [name, actual, minimum] of typeScale) {
      assert.ok(actual >= minimum, `${name} is ${actual}px at ${width}px; expected at least ${minimum}px`);
    }

    // iOS Safari zooms into any focused field rendered under 16px (#136).
    const fieldSizes = await page.$$eval('#brief input:not([type="hidden"]):not(#bot-field), #brief select, #brief textarea',
      controls => controls.map(control => [control.id, Number.parseFloat(getComputedStyle(control).fontSize)]));
    for (const [id, size] of fieldSizes) {
      assert.ok(size >= 16, `#${id} is ${size}px at ${width}px; iOS Safari zooms fields under 16px`);
    }

    const heroVisual = await page.evaluate(() => {
      const image = document.querySelector(".hero-atmosphere img");
      const hero = document.querySelector(".hero");
      const imageRect = image.getBoundingClientRect();
      const heroRect = hero.getBoundingClientRect();
      const photoRect = document.querySelector(".hero-atmosphere").getBoundingClientRect();
      const overlay = getComputedStyle(document.querySelector(".hero-atmosphere"), "::after").backgroundImage;
      return {
        photoBelowCopy: imageRect.top >= document.querySelector(".hero-copy").getBoundingClientRect().bottom - 1,
        photoHeight: imageRect.height,
        filter: getComputedStyle(image).filter,
        alt: image.alt,
        src: image.getAttribute("src"),
        srcset: image.srcset,
        mobileSource: document.querySelector(".hero-atmosphere source").srcset,
        mobileMedia: document.querySelector(".hero-atmosphere source").media,
        sizes: image.sizes,
        objectFit: getComputedStyle(image).objectFit,
        coversHero: Math.abs(imageRect.width - heroRect.width) < 1 && Math.abs(imageRect.height - heroRect.height) < 1,
        fillsPhotoRegion: Math.abs(imageRect.width - photoRect.width) < 1 && Math.abs(imageRect.height - photoRect.height) < 1,
        trimmedPhotoDistance: heroRect.bottom - photoRect.bottom,
        overlayAlpha: [...overlay.matchAll(/rgba\([^)]*,\s*([\d.]+)\s*\)/g)].map(match => Number(match[1])),
        primaryHref: document.querySelector(".hero-actions .btn.primary").getAttribute("href"),
        secondaryPresent: [...document.querySelectorAll(".hero-actions a")].some(link => /discover the atmosphere/i.test(link.textContent)),
      };
    });
    assert.equal(heroVisual.alt, "Illustrative photo of a long candlelit dinner table set with dahlias, glasses and folded napkins.", "hero image has meaningful scenic alt text");
    assert.match(heroVisual.src, /\/assets\/event-hero-1440\.webp$/, "hero uses the local event photo");
    assert.match(heroVisual.srcset, /480w.*960w.*1440w/, "hero offers responsive desktop image sizes");
    assert.match(heroVisual.mobileSource, /480w.*780w/, "hero offers a separate mobile crop");
    assert.equal(heroVisual.mobileMedia, "(max-width: 540px)", "mobile image source has a defined breakpoint");
    assert.equal(heroVisual.sizes, "100vw", "hero image size matches the full-width composition");
    assert.equal(heroVisual.objectFit, "cover", "hero image crops without distortion");
    assert.ok(heroVisual.fillsPhotoRegion, "hero image always covers its photograph region");
    if (width === 1280) {
      assert.ok(Math.abs(heroVisual.trimmedPhotoDistance) <= 1,
        `1280px photo fills the shortened hero (no dark tail): ${JSON.stringify(heroVisual)}`);
    } else {
      assert.ok(heroVisual.coversHero, "other viewport photos still cover their full hero background");
    }
    assert.ok(heroVisual.overlayAlpha.length >= 2 && heroVisual.overlayAlpha[0] >= (width <= 540 ? 0.85 : 0.9), "hero overlay preserves text contrast");
    assert.equal(heroVisual.primaryHref, "#inquire", "primary hero CTA keeps its destination");
    assert.equal(heroVisual.secondaryPresent, false, "secondary atmosphere CTA is absent");

    const carousel = await page.evaluate(() => {
      const deck = document.querySelector("#concept-deck");
      const bounds = element => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, width: rect.width, height: rect.height };
      };
      return {
        display: getComputedStyle(deck).display,
        overflowX: getComputedStyle(deck).overflowX,
        scrollLeft: deck.scrollLeft,
        clientWidth: deck.clientWidth,
        scrollWidth: deck.scrollWidth,
        previousDisabled: document.querySelector("#deck-previous").getAttribute("aria-disabled"),
        nextDisabled: document.querySelector("#deck-next").getAttribute("aria-disabled"),
        slides: [...deck.querySelectorAll(".concept")].map((card, index) => {
          const art = card.querySelector(".art");
          const image = art.querySelector("img");
          return {
            number: index + 1,
            accessibleLabel: card.getAttribute("aria-label"),
            title: card.querySelector("h3").textContent,
            badge: card.querySelector(":scope > small").textContent,
            art: bounds(art),
            image: { alt: image?.alt, src: image?.getAttribute("src"), box: bounds(image), objectFit: image ? getComputedStyle(image).objectFit : null },
            artworkText: art.textContent.trim(),
            badgeBounds: bounds(card.querySelector(":scope > small")),
            titleBounds: bounds(card.querySelector("h3")),
          };
        }),
      };
    });
    assert.equal(carousel.display, "flex", `${width}px keeps the formats in one horizontal deck`);
    assert.equal(carousel.overflowX, "auto", `${width}px allows horizontal carousel scrolling`);
    assert.ok(carousel.scrollWidth > carousel.clientWidth, `${width}px keeps more formats available by scrolling`);
    assert.equal(carousel.slides.length, 6, `${width}px exposes all six slides in the carousel`);
    assert.equal(carousel.previousDisabled, "true", `${width}px identifies the starting position: ${JSON.stringify({ scrollLeft: carousel.scrollLeft, clientWidth: carousel.clientWidth, scrollWidth: carousel.scrollWidth, previousDisabled: carousel.previousDisabled })}`);
    assert.equal(carousel.nextDisabled, "false", `${width}px identifies that more slides are available`);
    const expectedTitles = ["The Rooftop Social", "Live at Night", "A Private Occasion", "The Supper Club", "The Tasting Table", "The Corporate Social"];
    const expectedArtAlts = [
      "Illustrative photo of a glass-roofed rooftop terrace with tables set at dusk above a city skyline of domes and towers.",
      "Illustrative photo of a DJ’s hand over a turntable and mixer in a warm glow.",
      "Illustrative photo of round tables dressed in coral and gold linens with flowers in a leafy garden.",
      "Illustrative photo of guests sharing dishes and wine around a long candlelit table.",
      "Illustrative photo of guests swirling red wine beside boards of cheese, cured meats and olives.",
      "Illustrative photo of guests in smart attire mingling with sparkling wine at high tables in a warm lounge.",
    ];
    for (const slide of carousel.slides) {
      const number = String(slide.number).padStart(2, "0");
      assert.equal(slide.title, expectedTitles[slide.number - 1], `${width}px keeps slide ${number}'s title with its position`);
      assert.equal(slide.accessibleLabel, `${slide.number} of 6: ${slide.title}`, `${width}px gives slide ${number} a semantic name`);
      assert.ok(slide.badge.startsWith(`${number} /`), `${width}px keeps slide ${number}'s number with its category`);
      assert.ok(slide.badgeBounds.bottom <= slide.titleBounds.top + 1, `${width}px slide ${number}'s number does not overlap its title`);
      assert.equal(slide.image.alt, expectedArtAlts[slide.number - 1], `${width}px slide ${number} exposes its format-specific photo description`);
      assert.equal(slide.image.src, `/assets/event-photos/${["rooftop-social","live-at-night","private-occasion","supper-club","tasting-table","corporate-social"][slide.number - 1]}-1200.webp`, `${width}px slide ${number} uses a local photo asset`);
      assert.equal(slide.image.objectFit, "cover", `${width}px slide ${number} crops consistently without distortion`);
      assert.ok(Math.abs(slide.art.width / slide.art.height - 1.25) < 0.01, `${width}px slide ${number} keeps the shared 5:4 art frame`);
      assert.equal(slide.artworkText, "", `${width}px slide ${number} avoids duplicated text in the illustration`);
    }
    assert.equal(await page.locator(".deck-hint").isVisible(), width <= 850, `${width}px keeps swipe guidance on smaller screens and removes redundant desktop wording`);

    const audit = await page.evaluate(() => {
      const rgb = color => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const luminance = color => rgb(color).map(value => value / 255).map(value =>
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      const contrast = (foreground, background) => {
        const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
        return Number(((values[0] + 0.05) / (values[1] + 0.05)).toFixed(2));
      };
      const style = selector => getComputedStyle(document.querySelector(selector));
      const body = style("body");
      const hero = style(".hero");
      const partnerships = style(".partnerships");
      const inquiry = style(".inquiry");
      const feedback = document.querySelector("#form-feedback");
      const originalFeedback = { text: feedback.textContent, state: feedback.dataset.state || "" };
      feedback.dataset.state = "error";
      const errorColor = getComputedStyle(feedback).color;
      const errorBackground = getComputedStyle(feedback).backgroundColor;
      feedback.dataset.state = "success";
      const successColor = getComputedStyle(feedback).color;
      const successBackground = getComputedStyle(feedback).backgroundColor;
      const statusHeights = [];
      const statusStyles = [];
      for (const [state, text] of [
        ["", "Connecting to the secure inquiry service…"],
        ["error", "Online inquiries are temporarily unavailable. Please email us directly using the address shown here."],
        ["success", "Your inquiry has been accepted for processing. We’ll follow up at the email address you provided."],
      ]) {
        if (state) feedback.dataset.state = state;
        else delete feedback.dataset.state;
        feedback.textContent = text;
        statusHeights.push(Math.round(feedback.getBoundingClientRect().height));
        const feedbackStyle = getComputedStyle(feedback);
        statusStyles.push({
          background: feedbackStyle.backgroundColor,
          border: parseFloat(feedbackStyle.borderLeftWidth),
          shadow: feedbackStyle.boxShadow,
          clip: feedbackStyle.clipPath,
        });
      }
      if (originalFeedback.state) feedback.dataset.state = originalFeedback.state;
      else delete feedback.dataset.state;
      feedback.textContent = originalFeedback.text;
      const invalidField = document.querySelector("#name");
      invalidField.setAttribute("aria-invalid", "true");
      const invalidFieldStyle = getComputedStyle(invalidField);
      const errorField = {
        borderColor: invalidFieldStyle.borderTopColor,
        backgroundColor: invalidFieldStyle.backgroundColor,
      };
      invalidField.removeAttribute("aria-invalid");
      const fields = [...document.querySelectorAll("#intent,#name,#email,#business,#format,#guests,#idea")].map(field => {
        const style = getComputedStyle(field);
        const bounds = field.getBoundingClientRect();
        const label = document.querySelector(`label[for="${field.id}"]`);
        const labelBounds = label?.getBoundingClientRect();
        return {
          id: field.id,
          minHeight: bounds.height,
          borderStyle: style.borderTopStyle,
          borderWidth: parseFloat(style.borderTopWidth),
          backgroundColor: style.backgroundColor,
          disabled: field.disabled,
          opacity: style.opacity,
          labelOverlaps: Boolean(labelBounds && labelBounds.bottom > bounds.top + 1),
        };
      });
      const readings = [
        ["main copy", body.color, body.backgroundColor],
        ["muted copy on paper", style(".concepts-intro").color, body.backgroundColor],
        ["muted copy on warm ivory", style(".about p").color, style(".about").backgroundColor],
        ["conditional inquiry guidance", style(".field-help").color, inquiry.backgroundColor],
        ["red section accent", style(".concepts h2 em").color, body.backgroundColor],
        ["red section accent on warm ivory", style(".about h2 em").color, style(".about").backgroundColor],
        ["hero supporting copy", style(".hero p").color, hero.backgroundColor],
        ["hero eyebrow", style(".hero .eyebrow").color, hero.backgroundColor],
        ["hero heading accent", style(".hero h1 em").color, hero.backgroundColor],
        ["partnership supporting copy", style(".partnerships p").color, partnerships.backgroundColor],
        ["partnership heading accent", style(".partnerships h2 em").color, partnerships.backgroundColor],
        ["partnership PDF link", style(".partnership-download").color, partnerships.backgroundColor],
        ["header navigation", style("header nav a").color, style("header").backgroundColor],
        ["header inquiry link", style(".header-cta").color, style("header").backgroundColor],
        ["inquiry field labels", style("label").color, inquiry.backgroundColor],
        ["primary inquiry button", style(".hero .btn.primary").color, style(".hero .btn.primary").backgroundColor],
        ["band accent", style(".band span").color, style(".band").backgroundColor],
        ["enabled carousel arrow", style('.deck-arrow:not([aria-disabled="true"])').color, style('.deck-arrow:not([aria-disabled="true"])').backgroundColor],
        ["preview notice", style(".site-note").color, style(".site-note").backgroundColor],
        // The permanent colored 08N panel is gone. Plain outcome text sits
        // directly on the inquiry section's ivory surface.
        ["inquiry error message", errorColor, errorBackground === "rgba(0, 0, 0, 0)" ? inquiry.backgroundColor : errorBackground],
        ["inquiry success message", successColor, successBackground === "rgba(0, 0, 0, 0)" ? inquiry.backgroundColor : successBackground],
        ["footer supporting text", style("footer p").color, style("footer").backgroundColor],
      ].map(([name, foreground, background]) => ({ name, ratio: contrast(foreground, background) }));
      const selectors = [
        ".menu-toggle", ".header-cta", "header .logo", ".primary-nav > a:not(.btn)",
        ".deck-arrow", ".concept button", ".partnerships .btn",
        "#brief input:not([type=hidden]):not(#bot-field)", "#brief select", "#brief textarea",
        "#submit-inquiry", ".partnership-download", "footer a", ".site-note a",
      ];
      const targets = selectors.flatMap(selector => [...document.querySelectorAll(selector)].map(element => {
        const rect = element.getBoundingClientRect();
        const visible = rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== "hidden";
        return visible ? { selector, width: rect.width, height: rect.height } : null;
      }).filter(Boolean));
      return { readings, targets, fields, statusHeights, statusStyles, errorField };
    });
    for (const reading of audit.readings) {
      assert.ok(reading.ratio >= 4.5, `${reading.name} contrast is ${reading.ratio}:1 at ${width}px; expected at least 4.5:1`);
    }
    for (const target of audit.targets) {
      assert.ok(target.width >= 44 && target.height >= 44, `${target.selector} is a ${target.width.toFixed(1)}x${target.height.toFixed(1)}px target at ${width}px; expected at least 44x44px`);
    }
    for (const field of audit.fields) {
      assert.ok(field.minHeight >= 44, `${field.id} control is ${field.minHeight.toFixed(1)}px high at ${width}px`);
      assert.equal(field.borderStyle, "solid", `${field.id} has a visible solid boundary at ${width}px`);
      assert.ok(field.borderWidth >= 1, `${field.id} boundary is at least 1px at ${width}px`);
      assert.notEqual(field.backgroundColor, "rgba(0, 0, 0, 0)", `${field.id} has its own field surface at ${width}px`);
      assert.equal(field.labelOverlaps, false, `${field.id} label remains above its control at ${width}px`);
    }
    const disabledBusinessField = audit.fields.find(field => field.id === "business");
    assert.equal(disabledBusinessField.disabled, true, `${width}px shows the conditional business field as disabled before a path is selected`);
    assert.equal(disabledBusinessField.opacity, "1", `${width}px disabled field remains fully legible`);
    assert.notEqual(disabledBusinessField.backgroundColor, audit.fields.find(field => field.id === "name").backgroundColor, `${width}px disabled and editable fields have distinct surfaces`);
    assert.ok(audit.statusHeights[0] <= 2,
      `${width}px EN: neutral 08N status is visually clipped and has no card footprint: ${JSON.stringify(audit.statusHeights)}`);
    assert.equal(audit.statusStyles[0].clip, "inset(50%)",
      `${width}px neutral status remains a screen-reader-only live region`);
    for (const i of [1, 2]) {
      assert.ok(audit.statusHeights[i] >= 16,
        `${width}px real error/success feedback remains readable when necessary`);
      assert.equal(audit.statusStyles[i].background, "rgba(0, 0, 0, 0)",
        `${width}px: no colored 08N box for actual outcomes`);
      assert.equal(audit.statusStyles[i].border, 0,
        `${width}px: no 08N panel border`);
      assert.equal(audit.statusStyles[i].shadow, "none",
        `${width}px: no 08N notification box shadow`);
    }
    assert.equal(audit.errorField.borderColor, "rgb(116, 48, 55)", `${width}px error fields use the accessible red border`);
    assert.notEqual(audit.errorField.backgroundColor, "#faf8f2", `${width}px error fields receive a distinct surface`);

    const toggle = page.getByRole("button", { name: "Open navigation menu" });
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    if (width <= 850) {
      assert.ok(await toggle.isVisible(), `${width}px exposes the menu control`);
      const toggleBox = await toggle.boundingBox();
      assert.ok(toggleBox.width >= 44 && toggleBox.height >= 44, `${width}px menu control meets the 44px touch target: ${JSON.stringify(toggleBox)}`);
      assert.ok(await page.locator(".header-cta").isVisible(), `${width}px keeps the inquiry CTA visible`);
      assert.equal(await nav.isVisible(), false, `${width}px starts with the navigation disclosure closed`);
    } else {
      assert.ok(await nav.isVisible(), `${width}px keeps the desktop navigation visible`);
      assert.ok(await page.getByRole("link", { name: "Inquire", exact: true }).isVisible(), `${width}px shows the short inquiry CTA`);
      assert.equal(await toggle.isVisible(), false, `${width}px hides the mobile menu control`);
      for (const name of ["Our approach", "Event concepts", "For your business"]) {
        assert.ok(await page.getByRole("link", { name }).isVisible(), `${width}px shows ${name}`);
      }
    }

    await page.screenshot({ path: resolve(screenshotRoot, `${width}px.png`), fullPage: true });
    const cspViolations = await page.evaluate(() => window.__eventsCspViolations);
    assert.deepEqual(cspViolations, [], `${width}px page loads its scripts, fonts, styles and imagery without CSP violations`);
    await context.close();
  }

  // The visual grid must be completely opt-in: normal pages never mount it.
  const measurements = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await measurements.goto(baseUrl, { waitUntil: "load" });
  assert.equal(await measurements.locator("#ymg-layout-inspector").count(), 0,
    "the normal English homepage has no measurement overlay");
  await measurements.goto(baseUrl + "/?layout=1", { waitUntil: "load" });
  const overlay = measurements.locator("#ymg-layout-inspector");
  await overlay.waitFor();
  assert.equal(await measurements.locator('[data-ymg-layout-id="02B"]').count(), 1,
    "the main hero headline has a stable layout reference");
  assert.equal(await measurements.locator('[data-ymg-layout-id="08N"]').count(), 0,
    "the retired 08N panel no longer appears in the inspector catalog");
  assert.equal(await measurements.locator('[data-ymg-layout-id="08O"]').count(), 1,
    "the submit button keeps its original 08O layout reference");
  const inspectorSelect = overlay.locator("select");
  assert.ok((await inspectorSelect.locator("option").count()) >= 64,
    "the catalog covers section headings, cards, fields and footers");
  const inspectorButtons = overlay.locator('[data-action="inspect"]');
  assert.equal(await inspectorButtons.getAttribute("aria-pressed"), "true", "page clicking is protected in inspect mode");
  const rulerGeometry = async () => measurements.evaluate(() => {
    const root = document.querySelector("#ymg-layout-inspector").shadowRoot;
    const horizontal = root.querySelector(".ruler-horizontal");
    const vertical = root.querySelector(".ruler-vertical");
    const hRect = horizontal.getBoundingClientRect();
    const vRect = vertical.getBoundingClientRect();
    const hValue = Math.ceil((scrollX + 100) / 100) * 100;
    const vValue = Math.ceil((scrollY + 100) / 100) * 100;
    const getTick = (node, value, dimension) => {
      const tick = [...node.querySelectorAll(".tick")].find(item => item.textContent === String(value));
      return tick ? parseFloat(tick.style[dimension]) : null;
    };
    return {
      scrollX, scrollY, hOrigin: hRect.left, vOrigin: vRect.top,
      horizontalTick: getTick(horizontal, hValue, "left"),
      verticalTick: getTick(vertical, vValue, "top"),
      expectedX: hValue - scrollX, expectedY: vValue - scrollY,
      minorGridX: root.querySelector(".grid").style.getPropertyValue("--grid-x-small"),
      majorGridY: root.querySelector(".grid").style.getPropertyValue("--grid-y-major")
    };
  });
  await measurements.waitForFunction(() => {
    const root = document.querySelector("#ymg-layout-inspector").shadowRoot;
    return root.querySelector(".ruler-horizontal .tick") && root.querySelector(".ruler-vertical .tick");
  });
  const rulerAtTop = await rulerGeometry();
  assert.ok(Math.abs(rulerAtTop.hOrigin) <= 1 && Math.abs(rulerAtTop.vOrigin) <= 1,
    `grid and ruler must share the viewport origin: ${JSON.stringify(rulerAtTop)}`);
  assert.ok(Math.abs(rulerAtTop.horizontalTick - rulerAtTop.expectedX) <= 1 &&
    Math.abs(rulerAtTop.verticalTick - rulerAtTop.expectedY) <= 1,
    `ruler tick positions must match 100px grid: ${JSON.stringify(rulerAtTop)}`);
  await inspectorSelect.selectOption("07D");
  await measurements.waitForFunction(() => {
    const root = document.querySelector("#ymg-layout-inspector").shadowRoot;
    const nextValue = Math.ceil((scrollY + 100) / 100) * 100;
    return [...root.querySelectorAll(".ruler-vertical .tick")].some(t => t.textContent === String(nextValue));
  });
  const rulerAfterScroll = await rulerGeometry();
  assert.ok(rulerAfterScroll.scrollY > 100 &&
    Math.abs(rulerAfterScroll.horizontalTick - rulerAfterScroll.expectedX) <= 1 &&
    Math.abs(rulerAfterScroll.verticalTick - rulerAfterScroll.expectedY) <= 1,
    `scrolled ruler must remain aligned to grid: ${JSON.stringify(rulerAfterScroll)}`);
  const founderPosition = await measurements.locator('[data-ymg-layout-id="07D"]').boundingBox();
  assert.ok(founderPosition && founderPosition.y >= 0 && founderPosition.y < 900,
    "choosing a reference jumps directly to the selected region");
  const copyText = overlay.locator("textarea");
  assert.match(await copyText.inputValue(), /07D \(Founder biography\), 1440px viewport/);
  assert.match(await overlay.locator(".readout").textContent(), /Padding top/);
  await overlay.locator('[data-action="grid"]').click();
  assert.equal(await overlay.locator('[data-action="grid"]').getAttribute("aria-pressed"), "false", "grid can be hidden");
  await overlay.locator('[data-action="grid"]').click();
  await overlay.locator('[data-action="labels"]').click();
  assert.match(await overlay.locator('[data-action="labels"]').textContent(), /all/, "all element ID badges can be exposed");
  assert.match(await measurements.locator("#language-switch").getAttribute("href"), /\/it\/\?layout=1$/,
    "switching to Italian preserves opt-in measurement mode");
  await measurements.screenshot({ path: resolve(screenshotRoot, "inspector-desktop-1440.png"), fullPage: false });
  const collapseControl = overlay.locator('[data-action="collapse"]');
  await collapseControl.click();
  assert.equal(await collapseControl.getAttribute("aria-expanded"), "false", "inspector panel can minimize to reveal the page");
  assert.equal(await overlay.locator(".panel").evaluate(element => element.classList.contains("is-collapsed")), true);
  await collapseControl.click();
  assert.equal(await collapseControl.getAttribute("aria-expanded"), "true", "inspector panel can expand again");
  // Drag only from the title bar. The panel should stay at its drop point.
  const panel = overlay.locator(".panel");
  const titleBar = overlay.locator(".panel-title");
  const originalPanelBounds = await panel.boundingBox();
  const titleBounds = await titleBar.boundingBox();
  await measurements.mouse.move(titleBounds.x + 70, titleBounds.y + 15);
  await measurements.mouse.down();
  await measurements.mouse.move(titleBounds.x - 170, titleBounds.y + 125, { steps: 10 });
  await measurements.mouse.up();
  const droppedBounds = await panel.boundingBox();
  assert.ok(droppedBounds.x < originalPanelBounds.x - 90 && droppedBounds.y > originalPanelBounds.y + 50,
    `inspector moves to a user-selected point: ${JSON.stringify({ originalPanelBounds, droppedBounds })}`);
  await measurements.mouse.move(500, 500);
  const stationaryBounds = await panel.boundingBox();
  assert.ok(Math.abs(stationaryBounds.x - droppedBounds.x) <= 1 &&
    Math.abs(stationaryBounds.y - droppedBounds.y) <= 1,
    "inspector remains at the drop point after moving the pointer");
  await titleBar.focus();
  await measurements.keyboard.press("ArrowLeft");
  const keyboardBounds = await panel.boundingBox();
  assert.ok(Math.abs(keyboardBounds.x - droppedBounds.x + 10) <= 2,
    "focused title bar supports accessible 10px arrow-key movement");
  const beforeAction = await panel.boundingBox();
  await collapseControl.click();
  const afterAction = await panel.boundingBox();
  assert.ok(Math.abs(beforeAction.x - afterAction.x) <= 1 &&
    Math.abs(beforeAction.y - afterAction.y) <= 1,
    "clicking title action buttons does not start a drag");
  await collapseControl.click();
  await measurements.setViewportSize({ width: 800, height: 600 });
  // The inspector re-clamps on the window resize event, which can land after
  // setViewportSize resolves on slower CI runners; poll briefly before asserting.
  let resizedBounds = await panel.boundingBox();
  for (let attempt = 0; attempt < 40 &&
    (resizedBounds.x + resizedBounds.width > 801 || resizedBounds.y + resizedBounds.height > 601); attempt++) {
    await measurements.waitForTimeout(50);
    resizedBounds = await panel.boundingBox();
  }
  assert.ok(resizedBounds.x >= 0 && resizedBounds.y >= 0 &&
    resizedBounds.x + resizedBounds.width <= 800 + 1 &&
    resizedBounds.y + resizedBounds.height <= 600 + 1,
    `dragged inspector stays within a smaller viewport: ${JSON.stringify(resizedBounds)}`);
  await measurements.setViewportSize({ width: 1440, height: 900 });
  await inspectorButtons.click();
  assert.equal(await inspectorButtons.getAttribute("aria-pressed"), "false", "normal interaction can be restored");
  await measurements.locator('.primary-nav a[href="#offer"]').click();
  assert.equal(new URL(measurements.url()).hash, "#offer",
    "regular site navigation works after inspection is turned off");
  await overlay.locator('[data-action="close"]').click();
  assert.equal(await measurements.locator("#ymg-layout-inspector").count(), 0, "closing removes the inspector");
  assert.doesNotMatch(measurements.url(), /[?&]layout=1/, "closing strips the measurement query parameter");
  await measurements.close();

  const italianMeasure = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await italianMeasure.goto(baseUrl + "/it/?layout=1", { waitUntil: "load" });
  const italianOverlay = italianMeasure.locator("#ymg-layout-inspector");
  await italianOverlay.waitFor();
  assert.equal(await italianMeasure.locator('[data-ymg-layout-id="02B"]').count(), 1,
    "Italian page uses the same headline identifier");
  await italianOverlay.locator("select").selectOption("08D");
  assert.match(await italianOverlay.locator("textarea").inputValue(), /08D \(Inquiry type\), 390px viewport, Italian page/);
  const italianFieldPosition = await italianMeasure.locator('[data-ymg-layout-id="08D"]').boundingBox();
  assert.ok(italianFieldPosition && italianFieldPosition.y >= 0 && italianFieldPosition.y < 844,
    "Italian mobile selection jumps directly to its form field");
  const mobileInspectorPanel = await italianOverlay.locator(".panel").boundingBox();
  assert.ok(italianFieldPosition && mobileInspectorPanel && italianFieldPosition.y + italianFieldPosition.height < mobileInspectorPanel.y,
    "the selected mobile form field stays visible above the inspector control panel");
  await italianMeasure.screenshot({ path: resolve(screenshotRoot, "inspector-italian-mobile-390.png"), fullPage: false });
  await italianMeasure.close();

  // Turnstile is a security gate, not a cosmetic field: exercise each callback
  // with the same local API contract, without bypassing backend token validation.
  const verification = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await verification.addInitScript(() => {
    window.__verification = { callbacks: null, resets: 0 };
    window.turnstile = {
      render(selector, options) {
        window.__verification.callbacks = options;
        const host = document.querySelector(selector);
        const badge = document.createElement("div");
        badge.textContent = "Verification required";
        badge.style.height = "65px";
        host.appendChild(badge);
        return "test-widget";
      },
      reset() { window.__verification.resets += 1; },
    };
  });
  await verification.route("**/api/events/config", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ready: true, siteKey: "test-sitekey", action: "events_inquiry" }),
  }));
  let submittedBody = "";
  await verification.route("**/api/events/inquiry", async route => {
    submittedBody = route.request().postData() || "";
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await verification.goto(baseUrl, { waitUntil: "load" });
  await verification.waitForFunction(() => Boolean(window.__verification?.callbacks));
  const verificationGeometry = async () => verification.evaluate(() => {
    const host = document.querySelector("#turnstile-widget");
    const rect = host.getBoundingClientRect();
    return {
      y: rect.y, height: rect.height,
      verified: host.dataset.verified,
      childVisibility: getComputedStyle(host.firstElementChild).visibility,
      submitDisabled: document.querySelector("#submit-inquiry").disabled,
    };
  });
  const initial = await verificationGeometry();
  assert.equal(initial.verified, "false", "08M starts visible until Turnstile verifies");
  assert.equal(initial.childVisibility, "visible");
  assert.ok(initial.height >= 72, "08M reserves its full position before verification");
  await verification.evaluate(() => window.__verification.callbacks.callback("token-1"));
  const verified = await verificationGeometry();
  assert.equal(verified.verified, "true");
  assert.equal(verified.childVisibility, "hidden", "08M widget vanishes after a token");
  assert.equal(verified.submitDisabled, false, "submission is enabled only after verification");
  assert.equal(verified.y, initial.y, "widget disappearance cannot move its position");
  assert.equal(verified.height, initial.height, "verification cannot collapse the grid row");
  await verification.evaluate(() => window.__verification.callbacks["expired-callback"]());
  const expired = await verificationGeometry();
  assert.equal(expired.verified, "false", "expired token re-exposes the challenge");
  assert.equal(expired.childVisibility, "visible");
  assert.equal(expired.submitDisabled, true);
  assert.equal(expired.height, initial.height);
  await verification.evaluate(() => window.__verification.callbacks.callback("token-2"));
  await verification.evaluate(() => window.__verification.callbacks["error-callback"]());
  const errored = await verificationGeometry();
  assert.equal(errored.verified, "false", "Turnstile errors also expose challenge UI");
  assert.equal(errored.submitDisabled, true);
  await assertMailFallback(verification, "EN Turnstile error");
  await verification.locator("#intent").selectOption("private_celebration");
  await verification.locator("#name").fill("Test Sender");
  await verification.locator("#email").fill("sender@example.com");
  await verification.evaluate(() => window.__verification.callbacks.callback("token-final"));
  await verification.locator("#submit-inquiry").click();
  await verification.waitForFunction(() => window.__verification.resets === 1);
  assert.match(submittedBody, /cf-turnstile-response=token-final/, "inquiry sends a verified token");
  const afterSubmit = await verificationGeometry();
  assert.equal(afterSubmit.verified, "false", "new submission requires a fresh Turnstile token");
  assert.equal(afterSubmit.submitDisabled, true, "one-time token cannot be reused");
  assert.equal(afterSubmit.height, initial.height, "reset leaves a stable footprint");
  assert.equal(await verification.locator("#form-feedback").getAttribute("data-state"), "success",
    "the successful inquiry has an accessible visible success notification");
  assert.equal(await verification.locator("#form-feedback a").count(), 0, "success needs no email fallback link");
  await verification.unroute("**/api/events/inquiry");
  await verification.route("**/api/events/inquiry", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await verification.evaluate(() => window.__verification.callbacks.callback("token-retry"));
  await verification.locator("#submit-inquiry").click();
  await verification.waitForFunction(() => window.__verification.resets === 2);
  assert.ok((await verification.locator("#form-feedback").textContent()).startsWith("We couldn’t confirm whether your inquiry was received."), "a failed send keeps its existing status copy");
  await assertMailFallback(verification, "EN failed send");
  assert.equal(await verification.locator("#name").inputValue(), "Test Sender", "a failed send keeps the visitor's entries for a retry");
  await verification.evaluate(() => window.__verification.callbacks.callback("token-after-failure"));
  assert.equal(await verification.locator("#submit-inquiry").isDisabled(), false, "a fresh verification re-enables retry after a failed send");
  await verification.close();

  // #136: what a screen-reader or Safari visitor meets around sending and the
  // carousel. element.click() activates a control without focusing it, which is
  // how Safari taps and assistive technology behave.
  for (const locale of ["/", "/it/"]) {
    const assistive = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let inquiryStatus = 503;
    await assistive.addInitScript(() => {
      window.__resets = 0;
      window.turnstile = {
        render(selector, options) { window.__callbacks = options; return "test-widget"; },
        reset() { window.__resets += 1; },
      };
    });
    await assistive.route("**/api/events/config", route => route.fulfill({ json: { ready: true, siteKey: "test-sitekey", action: "events_inquiry" } }));
    await assistive.route("**/api/events/inquiry", route => route.fulfill({ status: inquiryStatus, json: { ok: inquiryStatus === 200 } }));
    await assistive.goto(baseUrl + locale, { waitUntil: "load" });
    await assistive.waitForFunction(() => Boolean(window.__callbacks));
    const turnstileEvent = (name, ...values) => assistive.evaluate(([callback, args]) => window.__callbacks[callback](...args), [name, values]);
    const feedback = assistive.locator("#form-feedback");
    const activeId = () => assistive.evaluate(() => document.activeElement.id);

    for (const id of ["offer", "concepts", "partners", "inquire"]) {
      const names = await assistive.evaluate(section => {
        const element = document.getElementById(section);
        const heading = document.getElementById(element.getAttribute("aria-labelledby"));
        return { named: Boolean(heading?.textContent.trim()), own: heading === element.querySelector("h2") };
      }, id);
      assert.deepEqual(names, { named: true, own: true }, `${locale} #${id}: a jump target is announced by its own heading`);
    }

    assert.equal(await assistive.evaluate(async () => {
      let rewrites = 0;
      const observer = new MutationObserver(records => { rewrites += records.length; });
      observer.observe(document.querySelector("#deck-status"), { childList: true, characterData: true, subtree: true });
      for (let index = 0; index < 3; index += 1) window.dispatchEvent(new Event("resize"));
      await new Promise(done => setTimeout(done, 50));
      observer.disconnect();
      return rewrites;
    }), 0, `${locale}: Safari's toolbar resizes do not re-announce an unchanged carousel position`);
    await assistive.evaluate(() => {
      document.querySelector("[data-concept]").focus();
      document.querySelector("#deck-next").click();
    });
    await assistive.waitForFunction(() => document.querySelector("#deck-status").textContent.startsWith("Format 2 "));
    assert.equal(await assistive.evaluate(() => document.activeElement.dataset.concept), "Rooftop evenings", `${locale}: an arrow tap scrolls the cards without moving focus into another card`);
    assert.equal(await assistive.evaluate(() => document.querySelector("#concept-deck").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true, cancelable: true }))), true, `${locale}: Alt+Left stays the browser's Back shortcut`);

    // What the Worker refuses is stopped at the field, before anything is sent:
    // otherwise the visitor only reads that receipt could not be confirmed.
    let refusedSends = 0;
    const countSend = request => { if (request.url().endsWith("/api/events/inquiry")) refusedSends += 1; };
    assistive.on("request", countSend);
    await turnstileEvent("callback", "token-unused");
    for (const [intentValue, values, invalid] of [
      ["venue_partnership", { name: "Test Sender", email: "sender@example", business: "Test Venue" }, "email"],
      ["venue_partnership", { name: "   ", email: "sender@example.com", business: "Test Venue" }, "name"],
      ["corporate_event", { name: "Test Sender", email: "sender@example.com", business: "   " }, "business"],
    ]) {
      await assistive.locator("#intent").selectOption(intentValue);
      for (const [id, value] of Object.entries(values)) await assistive.locator(`#${id}`).fill(value);
      await assistive.locator("#submit-inquiry").click();
      assert.deepEqual(await assistive.locator("#brief [aria-invalid='true']").evaluateAll(fields => fields.map(field => field.id)), [invalid], `${locale}: only the ${invalid} field the Worker would refuse is marked`);
      assert.equal(await activeId(), invalid, `${locale}: focus moves to the ${invalid} field to correct`);
    }
    assert.equal(refusedSends, 0, `${locale}: an inquiry the Worker would refuse is not sent`);
    assistive.off("request", countSend);

    await assistive.locator("#intent").selectOption("private_celebration");
    await assistive.locator("#name").fill("Test Sender");
    await assistive.locator("#email").fill("sender@example.com");
    await turnstileEvent("callback", "token-fails");
    await assistive.locator("#submit-inquiry").focus();
    await assistive.keyboard.press("Enter");
    await assistive.waitForFunction(() => window.__resets === 1);
    assert.equal(await activeId(), "form-feedback", `${locale}: focus moves to the failure instead of being lost with the disabled button`);
    const failure = await feedback.textContent();
    for (const [name, value] of [["callback", "token-refreshed"], ["expired-callback"], ["error-callback"], ["callback", "token-again"]]) {
      await turnstileEvent(name, value);
      assert.equal(await feedback.textContent(), failure, `${locale}: ${name} keeps the failed-send message`);
      await assertMailFallback(assistive, `${locale} failed send after ${name}`);
    }

    inquiryStatus = 200;
    await assistive.locator("#submit-inquiry").focus();
    await assistive.keyboard.press("Enter");
    await assistive.waitForFunction(() => window.__resets === 2);
    assert.equal(await activeId(), "form-feedback", `${locale}: focus moves to the confirmation`);
    const confirmation = await feedback.textContent();
    assert.notEqual(confirmation, failure, `${locale}: a retry replaces the earlier failure`);
    for (const [name, value] of [["callback", "token-after-success"], ["expired-callback"], ["error-callback"]]) {
      await turnstileEvent(name, value);
      assert.equal(await feedback.textContent(), confirmation, `${locale}: ${name} keeps the confirmation`);
      assert.equal(await feedback.getAttribute("data-state"), "success", `${locale}: ${name} cannot turn a sent inquiry into an error`);
    }

    // A visitor who has already moved on keeps their place.
    await turnstileEvent("callback", "token-moved-on");
    await assistive.locator("#guests").focus();
    await assistive.evaluate(() => document.querySelector("#submit-inquiry").click());
    await assistive.waitForFunction(() => window.__resets === 3);
    assert.equal(await activeId(), "guests", `${locale}: the result does not pull focus from another field`);
    await assistive.close();
  }

  // #134: direct buyer routes in the homepage offer summary, keyboard-driven at phone width.
  const offerRoutes = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await offerRoutes.route("https://fonts.googleapis.com/**", route => route.abort());
  await offerRoutes.route("https://fonts.gstatic.com/**", route => route.abort());
  for (const locale of ["", "/it/"]) {
    for (const [intent, format] of [["venue_partnership", "Let’s explore a partnership"], ["corporate_event", "Corporate Social"], ["private_celebration", "Private celebrations"]]) {
      await offerRoutes.goto(baseUrl + locale, { waitUntil: "load" });
      const label = `${locale || "EN"} ${intent}`;
      assert.equal(await offerRoutes.locator(".offer-route a[data-inquiry-intent]").count(), 3, `${label}: three direct buyer routes`);
      assert.ok(await offerRoutes.locator(".offer-summary").evaluate(section => section.scrollWidth <= section.clientWidth), `${label}: summary fits 390px`);
      const link = offerRoutes.locator(`.offer-route a[data-inquiry-intent="${intent}"]`);
      assert.ok((await link.boundingBox()).height >= 44, `${label}: route has a comfortable touch target`);
      await link.focus();
      await offerRoutes.keyboard.press("Enter");
      await offerRoutes.waitForFunction(() => location.hash === "#inquire");
      assert.equal(await offerRoutes.locator("#intent").inputValue(), intent, `${label}: Enter preselects the inquiry type`);
      assert.equal(await offerRoutes.locator("#format").inputValue(), format, `${label}: the type's default format follows`);
    }
  }
  await offerRoutes.screenshot({ path: resolve(screenshotRoot, "offer-routes-it-390px.png"), fullPage: false });
  await offerRoutes.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.route("https://fonts.googleapis.com/**", route => route.abort());
  await mobile.route("https://fonts.gstatic.com/**", route => route.abort());
  await mobile.goto(baseUrl, { waitUntil: "load" });
  const menu = mobile.locator(".menu-toggle");
  await menu.focus();
  await mobile.keyboard.press("Enter");
  assert.equal(await menu.getAttribute("aria-expanded"), "true", "keyboard opens the mobile navigation");
  for (const [name, hash] of [["Our approach", "#offer"], ["Event concepts", "#concepts"], ["For your business", "#partners"]]) {
    assert.ok(await mobile.getByRole("link", { name }).isVisible(), `${name} is reachable from the menu`);
    assert.ok(await mobile.locator(hash).count(), `${hash} destination exists`);
  }
  await mobile.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false", "Escape closes the mobile navigation");
  assert.equal(await mobile.evaluate(() => document.activeElement.matches(".menu-toggle")), true, "Escape returns focus to the menu control");
  await menu.click();
  await mobile.getByRole("link", { name: "Event concepts" }).click();
  await mobile.waitForFunction(() => location.hash === "#concepts");
  assert.equal(await menu.getAttribute("aria-expanded"), "false", "choosing a section closes the menu");
  assert.equal(await mobile.evaluate(() => document.activeElement.id), "concepts", "section navigation moves focus to its destination");

  const next = mobile.getByRole("button", { name: "Next event formats" });
  assert.equal(await mobile.getByRole("button", { name: "Previous event formats" }).getAttribute("aria-disabled"), "true", "carousel identifies its starting position");
  await next.click();
  await mobile.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft > 0
    && document.querySelector("#deck-previous").getAttribute("aria-disabled") === "false"
    && document.querySelector("#deck-status").textContent === "Format 2 of 6");
  assert.equal(await mobile.getByRole("button", { name: "Previous event formats" }).getAttribute("aria-disabled"), "false", "carousel state updates after scrolling");
  const expectedFormats = [
    { format: "Rooftop evenings", intent: "venue_partnership", required: true },
    { format: "Live music & DJs", intent: "venue_partnership", required: true },
    { format: "Private celebrations", intent: "private_celebration", required: false },
    { format: "Supper Club", intent: "venue_partnership", required: true },
    { format: "Wine pairing", intent: "venue_partnership", required: true },
    { format: "Corporate Social", intent: "corporate_event", required: true },
  ];
  const conceptCards = mobile.locator("#concept-deck .concept");
  assert.equal(await conceptCards.count(), expectedFormats.length, "each event format has an individual card");
  assert.equal(await mobile.locator("#business").isDisabled(), true, "the context field waits until an inquiry path is selected");
  for (const [index, route] of expectedFormats.entries()) {
    const card = conceptCards.nth(index);
    const action = card.locator("button[data-concept]");
    await action.scrollIntoViewIfNeeded();
    const artImage = card.locator("img.card-art-image");
    await artImage.evaluate(image => image.decode());
    const loadedArt = await artImage.evaluate(image => ({ width: image.naturalWidth, height: image.naturalHeight, path: new URL(image.currentSrc).pathname }));
    // srcset reports a density-corrected natural size, so check the 5:4 ratio and the served file.
    assert.ok(loadedArt.width > 0 && Math.abs(loadedArt.width / loadedArt.height - 1.25) < 0.01 && /^\/assets\/event-photos\/[a-z-]+-(?:700|1200)\.webp$/.test(loadedArt.path),`slide ${index + 1} loads a responsive 5:4 local photo: ${JSON.stringify(loadedArt)}`);
    await action.click();
    assert.equal(await mobile.locator("#format").inputValue(), route.format, `slide ${index + 1} preselects ${route.format}`);
    assert.equal(await mobile.locator("#intent").inputValue(), route.intent, `slide ${index + 1} chooses the matching inquiry path`);
    assert.equal(await mobile.locator("#format-context, #clear-format").count(), 0, "the dropdown alone shows the chosen format; no repeated status line or clear link");
    assert.equal(await mobile.locator("#brief").evaluate(form => new FormData(form).get("format")), route.format, `slide ${index + 1} puts its selected format in the direct-send form payload`);
    assert.equal(await mobile.locator("#business").evaluate(input => input.required), route.required, `${route.intent} asks for an organization name only when required`);
    if (route.intent === "private_celebration") {
      assert.match(await mobile.locator("#business-label").textContent(), /Preferred venue or location \(optional\)/, "private hosts see an optional location field, not an ownership claim");
      assert.match(await mobile.locator("#business-help").textContent(), /No venue yet\? That’s fine\./);
      await mobile.screenshot({ path: resolve(screenshotRoot, "private-inquiry-390px.png"), fullPage: true });
    }
    if (route.intent === "corporate_event") {
      assert.equal(await mobile.locator("#business-label").textContent(), "Company or team *", "corporate hosts see a company/team field");
      await mobile.screenshot({ path: resolve(screenshotRoot, "corporate-inquiry-390px.png"), fullPage: true });
    }
    if (index === 0) assert.equal(await mobile.evaluate(() => document.activeElement.id), "format", "choosing a card focuses the editable format control");
    await mobile.locator("#format").selectOption("");
    assert.equal(await mobile.locator("#format").inputValue(), "", `slide ${index + 1} can be cleared for a generic inquiry`);
    assert.equal(await mobile.locator("#intent").inputValue(), route.intent, `clearing slide ${index + 1} preserves the inquiry path`);
    assert.equal(await mobile.locator("#brief").evaluate(form => new FormData(form).get("format")), "", `clearing slide ${index + 1} sends an empty format for path-aware generic fallback`);
  }
  await mobile.goto(baseUrl, { waitUntil: "load" });
  const neutralEnglish = { value: "", label: "Any format — I’m open to ideas", sent: "", intent: "" };
  assert.deepEqual(await formatState(mobile), neutralEnglish, "the form starts with a neutral event format, not a partnership one");
  await mobile.getByRole("link", { name: "Tell us what you’re planning" }).click();
  assert.deepEqual(await formatState(mobile), neutralEnglish, "the generic CTA keeps the format neutral");
  for (const [intentValue, expected] of [["corporate_event", "Corporate Social"], ["private_celebration", "Private celebrations"], ["venue_partnership", "Let’s explore a partnership"]]) {
    await mobile.locator("#intent").selectOption(intentValue);
    const state = await formatState(mobile);
    assert.equal(state.value, expected, `${intentValue} applies its default while no format was chosen`);
    assert.equal(state.sent, expected, `${intentValue}: the submitted format matches the visible one`);
  }
  await mobile.goto(baseUrl, { waitUntil: "load" });
  await mobile.locator("#format").selectOption("Wine pairing");
  await mobile.locator("#intent").selectOption("corporate_event");
  assert.equal((await formatState(mobile)).sent, "Wine pairing", "a format chosen before the inquiry type is kept");
  await mobile.locator("#intent").selectOption("private_celebration");
  assert.equal((await formatState(mobile)).sent, "Wine pairing", "an explicit format survives inquiry-type changes");
  await mobile.locator("#format").selectOption("");
  await mobile.locator("#intent").selectOption("venue_partnership");
  assert.equal((await formatState(mobile)).sent, "", "a cleared format stays cleared when the type changes");
  await mobile.goto(baseUrl, { waitUntil: "load" });
  await mobile.locator("#format").selectOption("Supper Club");
  await mobile.getByRole("link", { name: "Explore a partnership" }).click();
  assert.deepEqual(await formatState(mobile), { value: "Supper Club", label: "Supper Club", sent: "Supper Club", intent: "venue_partnership" }, "the venue CTA sets the type without overriding an explicit format");
  await mobile.goto(baseUrl, { waitUntil: "load" });
  assert.equal(await mobile.locator("#business").getAttribute("placeholder"), "Choose an inquiry type",
    "English initial business placeholder is concise");
  assert.equal(await mobile.locator("#business-label").textContent(), "Choose an inquiry type",
    "English initial business label matches the placeholder");
  assert.equal(await mobile.locator("#budget").getAttribute("placeholder"), "Event or per-guest budget...",
    "budget placeholder matches approved wording");
  await mobile.locator("#intent").selectOption("private_celebration");
  assert.equal(await mobile.locator("#business").getAttribute("placeholder"), "If you already know...",
    "private celebration displays the optional short location placeholder");
  assert.equal(await mobile.locator("#business").evaluate(input => input.required), false,
    "private celebration keeps the venue optional");

  await mobile.locator("#format").selectOption("Wine pairing");
  await mobile.locator("#format").selectOption("");
  assert.equal(await mobile.locator("#format").inputValue(), "", "a manually selected event format can also be cleared");
  await mobile.getByRole("link", { name: "Explore a partnership" }).click();
  assert.equal(await mobile.locator("#intent").inputValue(), "venue_partnership", "the venue partnership CTA preselects the venue pathway");
  assert.equal(await mobile.locator("#business").evaluate(input => input.required), true, "venue operators are asked for their venue name");
  assert.equal(await mobile.getByRole("link", { name: "Contact us to discuss availability and a tailored proposal." }).count(), 0, "the below-carousel contact line is removed");
  assert.equal(await mobile.locator('a[href*="instagram.com"]').count(), 0, "the founder section no longer links to Instagram");
  await mobile.locator(".about").scrollIntoViewIfNeeded();
  await mobile.screenshot({ path: resolve(screenshotRoot, "founder-390px.png"), fullPage: true });
  await menu.click();
  const englishLanguageSwitch = mobile.getByRole("link", { name: "Read this site in Italian" });
  assert.ok(await englishLanguageSwitch.isVisible(), "the Italian language switch is available in the mobile navigation");
  await englishLanguageSwitch.click();
  assert.equal(new URL(mobile.url()).pathname, "/it/", "the mobile language switch opens the Italian home page");
  await mobile.waitForLoadState("load");
  const italianIcons = await mobile.evaluate(() => ({
    count: document.querySelectorAll("svg.ui-arrow").length,
    noUnicodeEmoji: !document.body.textContent.includes("↗"),
    headerWidth: document.querySelector(".header-cta svg.ui-arrow")?.getBoundingClientRect().width,
    heroWidth: document.querySelector(".hero-actions svg.ui-arrow")?.getBoundingClientRect().width,
    headerIntrinsic: document.querySelector(".header-cta svg.ui-arrow")?.getAttribute("width"),
    heroIntrinsic: document.querySelector(".hero-actions svg.ui-arrow")?.getAttribute("width"),
  }));
  assert.equal(italianIcons.count, 14, "Italian CTA links also all use SVG, not iOS emoji glyphs");
  assert.equal(italianIcons.noUnicodeEmoji, true);
  assert.equal(italianIcons.headerIntrinsic, "18", "Italian header arrow has explicit icon size even before CSS");
  assert.equal(italianIcons.heroIntrinsic, "18", "Italian hero arrow has explicit icon size even before CSS");
  assert.ok(italianIcons.heroWidth >= 17 && italianIcons.heroWidth <= 19,
    `Italian hero CTA arrow remains an 18px vector: ${JSON.stringify(italianIcons)}`);
  assert.ok(italianIcons.headerWidth === 0 || (italianIcons.headerWidth >= 17 && italianIcons.headerWidth <= 19),
    `Italian header arrow is 18px when its action is visible: ${JSON.stringify(italianIcons)}`);
  const italianFontStatuses = await mobile.evaluate(async () => {
    const [sans, serif] = await Promise.all([
      document.fonts.load('400 16px "DM Sans"', "città, ospitalità, Genova"),
      document.fonts.load('400 48px "Playfair Display"', "L’eleganza è in città"),
    ]);
    return [...sans, ...serif].map(face => face.status);
  });
  assert.ok(italianFontStatuses.length >= 2 && italianFontStatuses.every(status => status === "loaded"), "the Italian page loads local fonts for accented text");
  assert.equal(await mobile.locator("html").getAttribute("lang"), "it", "the Italian route declares its language");
  assert.equal(await mobile.getByRole("heading", { level: 1 }).textContent(), "Le grandi serateraramente nascono per caso.");
  const expectedItalianArtAlts = [
    "Foto illustrativa di una terrazza panoramica con copertura in vetro e tavoli apparecchiati al crepuscolo, sopra uno skyline di cupole e torri.",
    "Foto illustrativa della mano di un DJ su giradischi e mixer, in una calda luce soffusa.",
    "Foto illustrativa di tavoli rotondi con tovaglie corallo e oro e composizioni floreali in un giardino verde.",
    "Foto illustrativa di ospiti che condividono piatti e vino attorno a una lunga tavola a lume di candela.",
    "Foto illustrativa di ospiti che fanno roteare il vino rosso nel calice, accanto a taglieri di formaggi, salumi e olive.",
    "Foto illustrativa di ospiti in abito elegante che conversano con un calice di bollicine attorno a tavoli alti, in un lounge dalla luce calda.",
  ];
  assert.deepEqual(await mobile.locator("#concept-deck .card-art-image").evaluateAll(images => images.map(image => image.alt)), expectedItalianArtAlts, "Italian cards expose localized, format-specific photo descriptions");
  await mobile.waitForFunction(() => document.querySelector("#form-feedback").textContent.includes("L’invio online non è momentaneamente disponibile"));
  await assertMailFallback(mobile, "IT service unavailable");
  assert.deepEqual(await formatState(mobile), { value: "", label: "Nessuno in particolare, accetto proposte", sent: "", intent: "" }, "the Italian form starts with a neutral event format");
  await mobile.locator("#intent").selectOption("corporate_event");
  assert.deepEqual(await formatState(mobile), { value: "Corporate Social", label: "Evento aziendale", sent: "Corporate Social", intent: "corporate_event" }, "the Italian corporate path applies its localized default");
  await mobile.locator("#intent").selectOption("venue_partnership");
  assert.equal((await formatState(mobile)).label, "Vorrei valutare una collaborazione", "the Italian venue path applies its localized default");
  await mobile.reload({ waitUntil: "load" });
  await mobile.waitForFunction(() => document.querySelector("#form-feedback").textContent.includes("L’invio online non è momentaneamente disponibile"));
  assert.equal(await mobile.locator(".menu-toggle").getAttribute("aria-label"), "Apri il menu di navigazione");
  await mobile.locator("#intent").selectOption("venue_partnership");
  assert.equal(await mobile.locator("#business").evaluate(input => input.required), true, "venue path makes the business field required");
  const italianFieldGeometry = await mobile.evaluate(() => {
    const label = document.querySelector('label[for="business"]');
    const field = document.querySelector("#business");
    const labelBounds = label.getBoundingClientRect();
    const fieldBounds = field.getBoundingClientRect();
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      labelBottom: labelBounds.bottom,
      fieldTop: fieldBounds.top,
      labelWidth: labelBounds.width,
    };
  });
  assert.ok(italianFieldGeometry.documentWidth <= italianFieldGeometry.viewportWidth, `Italian long field labels keep the mobile form within the viewport: ${JSON.stringify(italianFieldGeometry)}`);
  assert.ok(italianFieldGeometry.labelBottom <= italianFieldGeometry.fieldTop + 1, `Italian long field label stays above its control: ${JSON.stringify(italianFieldGeometry)}`);
  assert.equal(await mobile.locator("#brief").evaluate(form => form.checkValidity()), false, "native constraint validation rejects an incomplete inquiry without submitting it");
  assert.deepEqual(await mobile.locator("#brief [aria-invalid='true']").evaluateAll(fields => fields.map(field => field.id)), ["name", "email", "business"], "all invalid required controls receive visible error state");
  assert.equal(await mobile.locator("#form-feedback").textContent(), "Controlla i campi evidenziati e correggi gli eventuali errori.", "Italian validation feedback is announced in the live status");
  assert.ok((await mobile.locator("#name").getAttribute("aria-describedby")).includes("form-required-note"), "the name field explains the required marker to assistive technology");
  assert.equal(await mobile.locator("#business").evaluate(field => getComputedStyle(field).borderTopColor), "rgb(116, 48, 55)", "invalid venue field shows the red error border");
  await mobile.getByLabel("Nome e cognome *").fill("Dante");
  await mobile.getByLabel("Indirizzo email *").fill("dante@example.com");
  assert.equal(await mobile.locator("#name").getAttribute("aria-invalid"), null, "valid name input clears its error state");
  assert.equal(await mobile.locator("#email").getAttribute("aria-invalid"), null, "valid email input clears its error state");
  assert.equal(await mobile.locator("#business").getAttribute("aria-invalid"), "true", "the remaining missing venue keeps its error state");
  await mobile.locator("#intent").selectOption("private_celebration");
  assert.equal(await mobile.locator("#business").evaluate(input => input.required), false, "private path makes the business field optional");
  assert.equal(await mobile.locator("#business").getAttribute("aria-invalid"), null, "making the business field optional clears its stale error state");
  assert.ok((await mobile.locator("#form-feedback").textContent()).includes("L’invio online non è momentaneamente disponibile"), "resolving field errors restores the service status that preceded validation");
  await assertMailFallback(mobile, "IT status restored after validation");
  assert.equal(await mobile.locator("#submit-inquiry").isDisabled(), true, "validation checks do not send or enable the inquiry");

  const ItalianRooftopButton = mobile.getByRole("button", { name: "Organizza una serata in terrazza" });
  await ItalianRooftopButton.scrollIntoViewIfNeeded();
  await ItalianRooftopButton.click();
  assert.equal(await mobile.locator("#format").inputValue(), "Rooftop evenings", "Italian card text keeps the accepted backend value");
  assert.equal(await mobile.locator("#intent").inputValue(), "venue_partnership", "the Italian card chooses the venue partnership pathway");
  assert.equal((await mobile.locator("#format option:checked").textContent()).trim(), "Serate in terrazza", "the Italian dropdown shows the localized format while sending the canonical value");
  await mobile.locator("#format").selectOption("");
  assert.equal(await mobile.locator("#format").inputValue(), "", "Italian users can remove a selected format");
  assert.equal(await mobile.locator("#intent").inputValue(), "venue_partnership", "clearing an Italian format preserves the venue inquiry path");
  assert.equal(await mobile.locator("#business-label").textContent(), "Locale o location *", "Italian venue field explains its purpose");
  assert.equal(await mobile.locator('a[href*="instagram.com"]').count(), 0, "the Italian founder section no longer links to Instagram");
  assert.equal(await mobile.locator(".offer-item, .faq-item, .process").count(), 0, "the Italian page drops the same repeated sections");
  const italianDownload = mobile.locator(".partnership-download");
  assert.equal(await italianDownload.getAttribute("href"), "/downloads/ymg-events-collaborazioni-location-it.pdf", "the Italian page offers the Italian PDF");
  assert.ok((await italianDownload.boundingBox()).height >= 44, "the Italian PDF link has a comfortable mobile target");
  const ItalianMobileMetrics = await mobile.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(ItalianMobileMetrics.documentWidth <= ItalianMobileMetrics.width, `390px Italian page has no horizontal overflow: ${JSON.stringify(ItalianMobileMetrics)}`);
  await mobile.screenshot({ path: resolve(screenshotRoot, "italian-390px.png"), fullPage: true });
  await mobile.setViewportSize({ width: 851, height: 900 });
  const ItalianTabletDesktopMetrics = await mobile.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    logoRight: document.querySelector(".logo").getBoundingClientRect().right,
    navLeft: document.querySelector(".primary-nav").getBoundingClientRect().left,
    navRight: document.querySelector(".primary-nav").getBoundingClientRect().right,
    actionsLeft: document.querySelector(".header-actions").getBoundingClientRect().left,
  }));
  assert.ok(ItalianTabletDesktopMetrics.documentWidth <= 851, `851px Italian page has no horizontal overflow: ${JSON.stringify(ItalianTabletDesktopMetrics)}`);
  assert.ok(ItalianTabletDesktopMetrics.logoRight <= ItalianTabletDesktopMetrics.navLeft + 0.5, `851px Italian wordmark and navigation do not collide: ${JSON.stringify(ItalianTabletDesktopMetrics)}`);
  assert.ok(ItalianTabletDesktopMetrics.navRight <= ItalianTabletDesktopMetrics.actionsLeft + 0.5, `851px Italian navigation and inquiry controls do not collide: ${JSON.stringify(ItalianTabletDesktopMetrics)}`);
  assert.ok(await mobile.locator("#language-switch").isVisible(), "the English language switch is visible at the desktop breakpoint");
  await mobile.screenshot({ path: resolve(screenshotRoot, "italian-851px.png"), fullPage: true });
  await mobile.setViewportSize({ width: 1440, height: 900 });
  const ItalianDesktopMetrics = await mobile.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(ItalianDesktopMetrics.documentWidth <= ItalianDesktopMetrics.width, `1440px Italian page has no horizontal overflow: ${JSON.stringify(ItalianDesktopMetrics)}`);
  assert.ok(await mobile.locator("#language-switch").isVisible(), "the English language switch is visible on desktop");
  for (const imageSelector of [".hero-atmosphere img", ".founder-portrait"]) {
    // Widening the viewport can make srcset switch sources mid-decode, which
    // rejects decode() while the new candidate loads; retry briefly.
    const loaded = await mobile.locator(imageSelector).evaluate(async image => {
      for (let attempt = 0; attempt < 20; attempt++) {
        try {
          await image.decode();
          return image.naturalWidth > 0;
        } catch {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      return image.complete && image.naturalWidth > 0;
    });
    assert.equal(loaded, true, `Italian ${imageSelector} loads as a real image before screenshot`);
  }
  await mobile.screenshot({ path: resolve(screenshotRoot, "italian-1440px.png"), fullPage: true });
  await mobile.setViewportSize({ width: 390, height: 844 });
  const ItalianPrivacyLink = mobile.locator('.site-note a[href="/it/privacy"]');
  await ItalianPrivacyLink.scrollIntoViewIfNeeded();
  await ItalianPrivacyLink.click();
  assert.equal(new URL(mobile.url()).pathname, "/it/privacy", "Italian privacy link preserves the selected language");
  assert.equal(await mobile.locator("html").getAttribute("lang"), "it");
  await mobile.locator("#privacy-language-switch").click();
  assert.equal(new URL(mobile.url()).pathname, "/privacy", "privacy language switch opens the English counterpart");
  assert.equal(await mobile.locator("html").getAttribute("lang"), "en");
  await mobile.locator("#privacy-language-switch").click();
  assert.equal(new URL(mobile.url()).pathname, "/it/privacy", "privacy language switch returns to its Italian counterpart");
  await mobile.close();

  const touchContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const touch = await touchContext.newPage();
  await touch.route("https://fonts.googleapis.com/**", route => route.abort());
  await touch.route("https://fonts.gstatic.com/**", route => route.abort());
  await touch.goto(baseUrl, { waitUntil: "load" });
  await touch.locator("#concept-deck .art").first().scrollIntoViewIfNeeded();
  // Let the lazily loaded card photos in view finish decoding, as a visitor would see them before swiping.
  await touch.locator("#concept-deck .card-art-image").evaluateAll(images => Promise.all(images.slice(0, 2).map(image => image.decode().catch(() => {}))));
  const artBounds = await touch.locator("#concept-deck .art").first().boundingBox();
  const touchSession = await touchContext.newCDPSession(touch);
  const touchY = Math.round(artBounds.y + artBounds.height / 2);
  const startX = Math.round(artBounds.x + artBounds.width * 0.85);
  await touch.evaluate(() => {
    window.carouselTouchEvents = [];
    for (const type of ["touchstart", "touchmove", "touchend"]) {
      document.querySelector("#concept-deck").addEventListener(type, () => window.carouselTouchEvents.push(type), { passive: true });
    }
  });
  await touchSession.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: touchY, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  // A real swipe travels past half a card (8 x 30px = 240px); shorter drags correctly snap back to card 1.
  for (let step = 1; step <= 8; step++) {
    await touchSession.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: startX - step * 30, y: touchY, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
    });
    await touch.waitForTimeout(25);
  }
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.waitForTimeout(600);
  const touchState = await touch.evaluate(() => {
    const deck = document.querySelector("#concept-deck");
    return {
      scrollLeft: deck.scrollLeft,
      scrollWidth: deck.scrollWidth,
      clientWidth: deck.clientWidth,
      maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia("(pointer: coarse)").matches,
      touchAction: getComputedStyle(deck).touchAction,
      touchEvents: window.carouselTouchEvents,
    };
  });
  assert.ok(touchState.scrollLeft > 5, `mobile touch swipe advances the horizontal deck: ${JSON.stringify(touchState)}`);
  await touch.close();
  await touchContext.close();

  const carouselKeyboard = await browser.newPage({ viewport: { width: 1024, height: 900 }, reducedMotion: "reduce" });
  await carouselKeyboard.route("https://fonts.googleapis.com/**", route => route.abort());
  await carouselKeyboard.route("https://fonts.gstatic.com/**", route => route.abort());
  await carouselKeyboard.goto(baseUrl, { waitUntil: "load" });
  const deck = carouselKeyboard.locator("#concept-deck");
  await deck.focus();
  await carouselKeyboard.keyboard.press("ArrowRight");
  await carouselKeyboard.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft > 1);
  assert.equal(await carouselKeyboard.evaluate(() => document.activeElement.id), "concept-deck", "ArrowRight scrolls the focused carousel without losing focus");
  await carouselKeyboard.keyboard.press("ArrowLeft");
  await carouselKeyboard.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft <= 4);

  const nextControl = carouselKeyboard.getByRole("button", { name: "Next event formats" });
  const previousControl = carouselKeyboard.getByRole("button", { name: "Previous event formats" });
  await nextControl.focus();
  await carouselKeyboard.keyboard.press("Enter");
  await carouselKeyboard.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft > 1);
  await carouselKeyboard.waitForFunction(() => document.querySelector("#deck-previous").getAttribute("aria-disabled") === "false");
  assert.equal(await previousControl.getAttribute("aria-disabled"), "false", "keyboard activation updates the previous control");
  for (let index = 0; index < 8 && await nextControl.getAttribute("aria-disabled") !== "true"; index++) {
    await nextControl.click();
    await carouselKeyboard.waitForTimeout(180);
  }
  assert.equal(await nextControl.getAttribute("aria-disabled"), "true", "carousel announces when no later slide remains");
  assert.equal(await previousControl.getAttribute("aria-disabled"), "false", "carousel keeps the previous control available at the end");
  await previousControl.focus();
  await carouselKeyboard.keyboard.press("Enter");
  await carouselKeyboard.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft < document.querySelector("#concept-deck").scrollWidth - document.querySelector("#concept-deck").clientWidth - 2);

  const firstAction = carouselKeyboard.locator("#concept-deck .concept").first().locator("button[data-concept]");
  await firstAction.focus();
  await carouselKeyboard.keyboard.press("ArrowRight");
  await carouselKeyboard.waitForFunction(() => document.activeElement.dataset.concept === "Live music & DJs");
  await carouselKeyboard.keyboard.press("ArrowLeft");
  await carouselKeyboard.waitForFunction(() => document.activeElement.dataset.concept === "Rooftop evenings");
  await carouselKeyboard.close();

  const keyboard = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await keyboard.route("https://fonts.googleapis.com/**", route => route.abort());
  await keyboard.route("https://fonts.gstatic.com/**", route => route.abort());
  await keyboard.goto(baseUrl, { waitUntil: "load" });
  await keyboard.keyboard.press("Tab");
  assert.equal(await keyboard.evaluate(() => document.activeElement.matches(".skip-link")), true, "skip link is the first keyboard stop");
  const skipState = await keyboard.evaluate(() => {
    const link = document.querySelector(".skip-link");
    const style = getComputedStyle(link);
    const bounds = link.getBoundingClientRect();
    return { outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth), top: bounds.top, bottom: bounds.bottom };
  });
  assert.ok(skipState.top >= 0 && skipState.bottom <= 844, `skip link is visible when focused: ${JSON.stringify(skipState)}`);
  assert.ok(skipState.outlineStyle !== "none" && skipState.outlineWidth >= 3, `skip link has visible keyboard focus: ${JSON.stringify(skipState)}`);
  await keyboard.keyboard.press("Enter");
  await keyboard.waitForFunction(() => location.hash === "#main-content" && document.activeElement.id === "main-content");
  assert.ok(await keyboard.getByRole("main").count(), "the skip target is the page's main landmark");
  await keyboard.close();

  const desktopKeyboard = await browser.newPage({ viewport: { width: 1024, height: 900 } });
  await desktopKeyboard.route("https://fonts.googleapis.com/**", route => route.abort());
  await desktopKeyboard.route("https://fonts.gstatic.com/**", route => route.abort());
  await desktopKeyboard.goto(baseUrl, { waitUntil: "load" });
  const expectedFocusOrder = [
    ".skip-link",
    ".logo",
    "#primary-navigation a[href='#offer']",
    "#primary-navigation a[href='#concepts']",
    "#primary-navigation a[href='#partners']",
    "#language-switch",
    ".header-cta",
  ];
  for (const selector of expectedFocusOrder) {
    await desktopKeyboard.keyboard.press("Tab");
    assert.equal(await desktopKeyboard.evaluate(selector => document.activeElement.matches(selector), selector), true, `Tab reaches ${selector} in document order`);
    const outline = await desktopKeyboard.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    assert.ok(outline.style !== "none" && outline.width >= 3, `${selector} shows keyboard focus: ${JSON.stringify(outline)}`);
  }
  let emailReached = false;
  for (let index = 0; index < 80 && !emailReached; index++) {
    await desktopKeyboard.keyboard.press("Tab");
    emailReached = await desktopKeyboard.evaluate(() => document.activeElement.id === "email");
  }
  assert.ok(emailReached, "keyboard navigation reaches the inquiry email field without a trap");
  const emailFocus = await desktopKeyboard.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  assert.ok(emailFocus.style !== "none" && emailFocus.width >= 3, `form focus remains visible: ${JSON.stringify(emailFocus)}`);
  assert.ok(await desktopKeyboard.getByLabel("Your name *").count(), "the name field has an accessible label");
  assert.ok(await desktopKeyboard.getByLabel("Email address *").count(), "the email field has an accessible label");
  assert.ok(await desktopKeyboard.getByLabel("What are you inquiring about? *").count(), "the inquiry type control has an accessible label");
  assert.equal(await desktopKeyboard.locator("#form-feedback").getAttribute("aria-live"), "polite", "form feedback is announced politely");
  await desktopKeyboard.close();

  const reducedMotion = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await reducedMotion.route("https://fonts.googleapis.com/**", route => route.abort());
  await reducedMotion.route("https://fonts.gstatic.com/**", route => route.abort());
  await reducedMotion.addInitScript(() => {
    window.__scrollCalls = [];
    const record = (method, options) => {
      const behavior = typeof options === "string" ? options : options?.behavior ?? "auto";
      window.__scrollCalls.push({ method, behavior });
    };
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function(options) {
      record("scrollIntoView", options);
      return scrollIntoView.call(this, options);
    };
    const scrollBy = Element.prototype.scrollBy;
    Element.prototype.scrollBy = function(options, y) {
      record("scrollBy", options);
      return scrollBy.call(this, options, y);
    };
  });
  await reducedMotion.goto(baseUrl, { waitUntil: "load" });
  const motionStyles = await reducedMotion.evaluate(() => ({
    preference: matchMedia("(prefers-reduced-motion: reduce)").matches,
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    transitionSeconds: Number.parseFloat(getComputedStyle(document.querySelector(".header-cta")).transitionDuration),
  }));
  assert.equal(motionStyles.preference, true, "browser reduced-motion preference reaches the page");
  assert.equal(motionStyles.scrollBehavior, "auto", "CSS anchor scrolling stops being smooth for reduced-motion users");
  assert.ok(motionStyles.transitionSeconds <= 0.0001, `nonessential transitions are reduced: ${JSON.stringify(motionStyles)}`);
  await reducedMotion.getByRole("button", { name: "Next event formats" }).click();
  await reducedMotion.waitForFunction(() => document.querySelector("#concept-deck").scrollLeft > 0);
  await reducedMotion.getByRole("button", { name: /Explore a rooftop evening/ }).click();
  assert.equal(await reducedMotion.locator("#format").inputValue(), "Rooftop evenings", "reduced-motion preference keeps concept navigation usable");
  const scrollCalls = await reducedMotion.evaluate(() => window.__scrollCalls);
  assert.ok(scrollCalls.some(call => call.method === "scrollBy" && call.behavior === "auto"), `carousel avoids smooth scrolling: ${JSON.stringify(scrollCalls)}`);
  assert.ok(scrollCalls.some(call => call.method === "scrollIntoView" && call.behavior === "auto"), `concept actions avoid smooth scrolling: ${JSON.stringify(scrollCalls)}`);
  assert.ok(scrollCalls.every(call => call.behavior !== "smooth"), `no recorded interaction overrides the reduced-motion preference: ${JSON.stringify(scrollCalls)}`);
  await reducedMotion.close();

  const privacy = await browser.newPage();
  await privacy.route("https://fonts.googleapis.com/**", route => route.abort());
  await privacy.route("https://fonts.gstatic.com/**", route => route.abort());
  for (const path of ["/", "/privacy", "/robots.txt", "/sitemap.xml", "/assets/favicon.svg", "/it/", "/it/privacy"]) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, `${path} continues to resolve after adding the custom not-found route`);
  }
  const privacyResponse = await privacy.goto(`${baseUrl}/privacy`, { waitUntil: "load" });
  assert.equal(privacyResponse.status(), 200, "privacy page is available");
  const privacyReadability = await privacy.evaluate(() => {
    const rgb = color => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const luminance = color => rgb(color).map(value => value / 255).map(value =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const contrast = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return Number(((values[0] + 0.05) / (values[1] + 0.05)).toFixed(2));
    };
    const main = document.querySelector("main");
    const body = getComputedStyle(document.body);
    return {
      fontSize: Number.parseFloat(body.fontSize),
      lineHeight: Number.parseFloat(body.lineHeight) / Number.parseFloat(body.fontSize),
      bodyContrast: contrast(body.color, body.backgroundColor),
      smallContrast: contrast(getComputedStyle(document.querySelector("small")).color, body.backgroundColor),
      links: [...main.querySelectorAll("a[href]")].map(link => {
        const rect = link.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    };
  });
  assert.ok(privacyReadability.fontSize >= 16, `privacy text is ${privacyReadability.fontSize}px or larger`);
  assert.ok(privacyReadability.lineHeight >= 1.7, `privacy text line spacing remains generous: ${privacyReadability.lineHeight}`);
  assert.ok(privacyReadability.bodyContrast >= 4.5, `privacy body contrast is ${privacyReadability.bodyContrast}:1`);
  assert.ok(privacyReadability.smallContrast >= 4.5, `privacy small-text contrast is ${privacyReadability.smallContrast}:1`);
  for (const link of privacyReadability.links) {
    assert.ok(link.width >= 24 && link.height >= 24, `privacy text link is a ${link.width.toFixed(1)}x${link.height.toFixed(1)}px target; expected at least 24x24px`);
  }
  const missingResponse = await privacy.goto(`${baseUrl}/does-not-exist`, { waitUntil: "load" });
  assert.equal(missingResponse.status(), 404, "unknown static paths keep a real 404 status");
  assert.equal(await privacy.locator("html").getAttribute("lang"), "en", "an unknown English path receives the English recovery page");
  assert.equal(await privacy.getByRole("heading", { level: 1 }).textContent(), "We couldn’t find that page.");
  assert.equal(await privacy.getByRole("link", { name: "Back to YMG Events home" }).getAttribute("href"), "/");
  assert.equal(await privacy.getByRole("link", { name: "Explore event formats" }).getAttribute("href"), "/#concepts");
  assert.equal(await privacy.getByRole("link", { name: "Contact YMG Events" }).getAttribute("href"), "/#inquire");
  await privacy.setViewportSize({ width: 390, height: 844 });
  const english404Layout = await privacy.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    targets: [...document.querySelectorAll(".button, .secondary-links a")].map(link => link.getBoundingClientRect().height),
  }));
  assert.ok(english404Layout.documentWidth <= english404Layout.viewportWidth, `English 390px 404 has no horizontal overflow: ${JSON.stringify(english404Layout)}`);
  assert.ok(english404Layout.targets.every(height => height >= 44), `404 recovery links have comfortable targets: ${JSON.stringify(english404Layout.targets)}`);
  await privacy.screenshot({ path: resolve(screenshotRoot, "404-390px.png"), fullPage: true });

  for (const path of ["/missing-page/", "/a/deep/missing-page", "/it/missing-page", "/it/a/deep/missing-page/"]) {
    const response = await privacy.goto(`${baseUrl}${path}`, { waitUntil: "load" });
    assert.equal(response.status(), 404, `${path} remains a genuine 404, including slash variants`);
    const isItalian = path.startsWith("/it/");
    assert.equal(await privacy.locator("html").getAttribute("lang"), isItalian ? "it" : "en", `${path} receives the nearest language-specific recovery page`);
    assert.equal(await privacy.getByRole("heading", { level: 1 }).textContent(), isItalian ? "Non troviamo questa pagina." : "We couldn’t find that page.");
  }
  await privacy.screenshot({ path: resolve(screenshotRoot, "italian-404-390px.png"), fullPage: true });
  await privacy.goto(`${baseUrl}/another-missing-page`, { waitUntil: "load" });
  await privacy.keyboard.press("Tab");
  assert.equal(await privacy.evaluate(() => document.activeElement.classList.contains("skip-link")), true, "the 404 page has a visible keyboard skip link");
  await privacy.keyboard.press("Enter");
  assert.equal(await privacy.evaluate(() => document.activeElement.id), "main-content", "the skip link moves keyboard focus to the recovery message");
  await privacy.close();

  const noScriptContext = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const noScript = await noScriptContext.newPage();
  await noScript.route("https://fonts.googleapis.com/**", route => route.abort());
  await noScript.route("https://fonts.gstatic.com/**", route => route.abort());
  for (const [path, copy] of [["/", "Online inquiries need JavaScript."], ["/it/", "Per inviare la richiesta online serve JavaScript."]]) {
    await noScript.goto(`${baseUrl}${path}`, { waitUntil: "load" });
    const note = noScript.locator(".form-noscript");
    assert.ok(await note.isVisible(), `${path}: without JavaScript the form shows a contact path`);
    assert.ok((await note.textContent()).startsWith(copy), `${path}: the script-disabled note is localized`);
    assert.equal(await note.locator("a").getAttribute("href"), "mailto:hello@ymgconsultingservices.com");
    const layout = await noScript.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth }));
    assert.ok(layout.doc <= layout.vw, `${path}: the script-disabled note fits the mobile viewport`);
  }
  await noScriptContext.close();

  await checkEvening({ browser, baseUrl, widths, screenshotRoot });

  const runType = fullMatrix ? "Full responsive matrix" : "Focused responsive smoke";
  console.log(`${runType} passed at ${widths.join(", ")} CSS-pixel widths; screenshots saved to ${screenshotRoot}`);
} finally {
  if (browser) await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
