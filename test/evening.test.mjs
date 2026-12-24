import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { choices, defaultEvening, fromToken, keys, labels, summarize, toInquiry, toToken } from "../dist/assets/evening-choices.js";
import { buildEvening } from "../dist/assets/evening-plan.js";

const read = path => readFileSync(new URL(`../dist/${path}`, import.meta.url), "utf8");
const pages = { en: read("evening.html"), it: read("it/serata.html") };
const homes = { en: read("index.html"), it: read("it/index.html") };
const every = choices.format.flatMap(format => choices.guests.flatMap(guests => choices.finish.flatMap(finish => choices.day.map(day => ({ format, guests, finish, day })))));

test("every combination gives a complete running order in time order, in both languages", () => {
  assert.equal(every.length, 64);
  // Times after midnight belong to the same night.
  const minutes = time => { const [h, m] = time.split(":").map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
  for (const evening of every) {
    const [en, it] = ["en", "it"].map(locale => buildEvening(evening, locale));
    for (const plan of [en, it]) {
      assert.equal(plan.moments.length, 6);
      assert.equal(plan.notes.length, 2);
      for (const text of [...plan.notes, ...plan.moments.flatMap(Object.values)]) assert.ok(typeof text === "string" && text.trim(), JSON.stringify(evening));
      const times = plan.moments.map(moment => minutes(moment.time));
      assert.deepEqual(times, [...times].sort((a, b) => a - b), JSON.stringify(plan.moments));
    }
    assert.deepEqual(en.moments.map(moment => moment.time), it.moments.map(moment => moment.time), "both languages show the same times");
  }
});

test("each choice visibly changes the evening", () => {
  const base = JSON.stringify(buildEvening(defaultEvening, "en"));
  for (const key of keys) for (const value of choices[key]) {
    if (value === defaultEvening[key]) continue;
    assert.notEqual(JSON.stringify(buildEvening({ ...defaultEvening, [key]: value }, "en")), base, `${key}: ${value}`);
  }
});

test("evening links round-trip, and unknown links are ignored", () => {
  for (const evening of every) assert.deepEqual(fromToken(toToken(evening)), evening);
  for (const bad of ["", undefined, "supper", "supper.30-60.talk", "supper.30-60.talk.midweek.x", "party.30-60.talk.midweek", "constructor.30-60.talk.midweek", "<img>.30-60.talk.midweek"]) {
    assert.equal(fromToken(bad), null, String(bad));
  }
});

test("a pictured evening only fills in values the inquiry form already offers", () => {
  for (const [locale, home] of Object.entries(homes)) {
    const options = id => [...home.match(new RegExp(`<select id="${id}"[\\s\\S]*?</select>`))[0].matchAll(/<option(?: value="([^"]*)")?[^>]*>([^<]*)/g)]
      .map(([, value, text]) => (value ?? text).replaceAll("&amp;", "&"));
    for (const evening of every) {
      const inquiry = toInquiry(evening, locale);
      assert.deepEqual(Object.keys(inquiry).sort(), ["format", "guests", "idea", "intent", "timing"], "no personal details are filled in");
      for (const id of ["intent", "format", "guests"]) assert.ok(options(id).includes(inquiry[id]), `${locale} ${id}: ${inquiry[id]}`);
      assert.ok(inquiry.idea.includes(summarize(evening, locale).slice(1)));
    }
  }
});

test("both pages contain the default evening before any script runs", () => {
  for (const [locale, page] of Object.entries(pages)) {
    const plan = buildEvening(defaultEvening, locale);
    const shown = part => [...page.matchAll(new RegExp(`data-part="${part}">([^<]*)<`, "g"))].map(match => match[1]);
    for (const part of ["time", "title", "guests", "ymg", "team"]) assert.deepEqual(shown(part), plan.moments.map(moment => moment[part]), `${locale} ${part}`);
    for (const note of plan.notes) assert.ok(page.includes(`<li>${note}</li>`), note);
    assert.ok(page.includes(`>${summarize(defaultEvening, locale)}</h2>`));
    for (const key of keys) {
      const radios = [...page.matchAll(new RegExp(`<input type="radio" name="${key}" value="([^"]+)"( checked)?><span>([^<]*)`, "g"))];
      assert.deepEqual(radios.map(([, value, , label]) => [value, label]), choices[key].map(value => [value, labels[locale][key][value]]));
      assert.deepEqual(radios.filter(radio => radio[2]).map(radio => radio[1]), [defaultEvening[key]]);
    }
  }
});

test("the page is an example: no price, past event, client or guarantee, and it asks for no personal data", () => {
  const plans = every.flatMap(evening => ["en", "it"].map(locale => JSON.stringify(buildEvening(evening, locale)))).join(" ");
  for (const text of [pages.en, pages.it, plans]) {
    assert.doesNotMatch(text, /€|\bEUR\b|Parlor|Ladid|testimonial|testimonianz|we have hosted|abbiamo ospitato/i);
    assert.doesNotMatch(text, /enquir|guaranteed|garantit/i);
  }
  assert.match(pages.en, /An example to start from\./);
  assert.match(pages.it, /Un esempio da cui partire\./);
  for (const page of Object.values(pages)) {
    assert.doesNotMatch(page, /<(?:input type="(?!radio")|textarea|select)/);
    assert.doesNotMatch(page, /<style|↗/);
  }
  for (const script of ["evening-page.js", "evening-choices.js", "evening-plan.js"]) {
    assert.doesNotMatch(read(`assets/${script}`), /localStorage|sessionStorage|document\.cookie|fetch\(|innerHTML/);
  }
});

test("the two languages point to each other, and each homepage links its own page", () => {
  assert.match(pages.en, /id="language-switch"[^>]*href="\/it\/serata"/);
  assert.match(pages.it, /id="language-switch"[^>]*href="\/evening"/);
  for (const page of Object.values(pages)) {
    assert.ok(page.includes('hreflang="en" href="https://events.ymgconsultingservices.com/evening"'));
    assert.ok(page.includes('hreflang="it" href="https://events.ymgconsultingservices.com/it/serata"'));
  }
  assert.match(homes.en, /<a class="partnership-evening" href="\/evening">/);
  assert.match(homes.it, /<a class="partnership-evening" href="\/it\/serata">/);
});

test("Italian visitors stay in Italian, and the evening page speaks to hotels and other venues too", () => {
  for (const page of [homes.it, pages.it]) {
    assert.match(page, /<div class="footer-identity"><a class="logo" href="\/it\/">/, "the footer logo returns to the Italian homepage");
  }
  // "Locale" suggests a bar or club; hotels, historic buildings and terraces have "spazi" (#102).
  assert.match(pages.it, /<h1>Immagina una serata <em>nei tuoi spazi\.<\/em><\/h1>/);
  const plans = every.map(evening => JSON.stringify(buildEvening(evening, "it"))).join(" ");
  assert.doesNotMatch(pages.it + plans, /tuo locale|la sala|in sala|a modo suo/);
});
