import { defaultEvening, fromToken, keys, summarize, toToken } from "./evening-choices.js";
import { buildEvening } from "./evening-plan.js";

const locale = document.documentElement.lang === "it" ? "it" : "en";
const copied = locale === "it"
  ? { done: "Link copiato. Chi lo apre vede questa serata.", failed: "Copia il link dalla barra degli indirizzi: porta a questa serata." }
  : { done: "Link copied. Anyone who opens it sees this evening.", failed: "Copy the link from the address bar: it opens this evening." };

const controls = document.getElementById("evening-choices");
const moments = [...document.querySelectorAll(".evening-moment")];
const notes = [...document.querySelectorAll(".evening-notes li")];
const summary = document.getElementById("evening-summary");
const languageSwitch = document.getElementById("language-switch");
const languagePath = languageSwitch.getAttribute("href");
const shareStatus = document.getElementById("evening-share-status");

const show = evening => {
  const plan = buildEvening(evening, locale);
  plan.moments.forEach((moment, index) => {
    for (const [part, text] of Object.entries(moment)) moments[index].querySelector(`[data-part="${part}"]`).textContent = text;
  });
  plan.notes.forEach((note, index) => { notes[index].textContent = note; });
  summary.textContent = summarize(evening, locale);
  const token = toToken(evening);
  for (const link of document.querySelectorAll("[data-evening-inquiry]")) link.href = `${locale === "it" ? "/it/" : "/"}#evening=${token}`;
  languageSwitch.href = `${languagePath}#${token}`;
  shareStatus.textContent = "";
};

const select = evening => {
  for (const key of keys) controls.elements[key].value = evening[key];
  show(evening);
};

controls.addEventListener("change", () => {
  const evening = Object.fromEntries(keys.map(key => [key, controls.elements[key].value]));
  history.replaceState(null, "", `#${toToken(evening)}`);
  show(evening);
});
controls.addEventListener("submit", event => event.preventDefault());

const openLink = () => {
  const evening = fromToken(location.hash.slice(1));
  if (evening) select(evening);
};
window.addEventListener("hashchange", openLink);
// Browsers can restore old radio choices on reload, so the link always decides.
select(fromToken(location.hash.slice(1)) || defaultEvening);

document.getElementById("evening-share").addEventListener("click", async () => {
  const token = toToken(Object.fromEntries(keys.map(key => [key, controls.elements[key].value])));
  history.replaceState(null, "", `#${token}`);
  try {
    await navigator.clipboard.writeText(location.href);
    shareStatus.textContent = copied.done;
  } catch {
    shareStatus.textContent = copied.failed;
  }
});
