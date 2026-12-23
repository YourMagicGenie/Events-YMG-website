// The four choices behind an example evening, shared by the evening page and the
// inquiry form. They travel only in the link's # part, which browsers never send
// to a server, and nothing is stored on the device.
export const choices = {
  format: ["rooftop", "music", "supper", "wine"],
  guests: ["under-30", "30-60", "60-100", "100-plus"],
  finish: ["talk", "dance"],
  day: ["midweek", "weekend"],
};
export const keys = Object.keys(choices);
export const defaultEvening = { format: "supper", guests: "30-60", finish: "talk", day: "midweek" };

// Values the inquiry form and the Worker already accept.
const formFormats = { rooftop: "Rooftop evenings", music: "Live music & DJs", supper: "Supper Club", wine: "Wine pairing" };
const formGuests = { "under-30": "Under 30", "30-60": "30–60", "60-100": "60–100", "100-plus": "100+" };

export const labels = {
  en: {
    format: { rooftop: "Rooftop evening", music: "Live music or DJ", supper: "Supper club", wine: "Wine pairing" },
    guests: { "under-30": "Under 30", "30-60": "30–60", "60-100": "60–100", "100-plus": "100+" },
    finish: { talk: "In conversation", dance: "On the dance floor" },
    day: { midweek: "Midweek", weekend: "Weekend" },
  },
  it: {
    format: { rooftop: "Serata in terrazza", music: "Live o DJ set", supper: "Cena in compagnia", wine: "Vino e abbinamenti" },
    guests: { "under-30": "Meno di 30", "30-60": "30–60", "60-100": "60–100", "100-plus": "Oltre 100" },
    finish: { talk: "Chiacchierando", dance: "In pista" },
    day: { midweek: "In settimana", weekend: "Nel weekend" },
  },
};

const phrases = {
  en: {
    guests: { "under-30": "under 30 guests", "30-60": "30–60 guests", "60-100": "60–100 guests", "100-plus": "100+ guests" },
    finish: { talk: "ending in conversation", dance: "ending on the dance floor" },
    day: { midweek: "midweek", weekend: "at the weekend" },
    timing: { midweek: "A midweek evening", weekend: "A weekend evening" },
    idea: summary => `Pictured on your website: ${summary}.`,
  },
  it: {
    guests: { "under-30": "meno di 30 ospiti", "30-60": "30–60 ospiti", "60-100": "60–100 ospiti", "100-plus": "oltre 100 ospiti" },
    finish: { talk: "con finale tra chiacchiere", dance: "con finale in pista" },
    day: { midweek: "in settimana", weekend: "nel weekend" },
    timing: { midweek: "Una sera in settimana", weekend: "Una sera nel weekend" },
    idea: summary => `Immaginata sul vostro sito: ${summary}.`,
  },
};

export const toToken = evening => keys.map(key => evening[key]).join(".");

/** Reads "supper.30-60.talk.midweek"; anything incomplete or unknown is ignored. */
export function fromToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== keys.length || !keys.every((key, index) => choices[key].includes(parts[index]))) return null;
  return Object.fromEntries(keys.map((key, index) => [key, parts[index]]));
}

export function summarize(evening, locale) {
  const copy = phrases[locale];
  return [labels[locale].format[evening.format], copy.guests[evening.guests], copy.day[evening.day], copy.finish[evening.finish]].join(", ");
}

const lowerFirst = text => text[0].toLowerCase() + text.slice(1);

/** What the inquiry form starts with. Every field stays editable before sending. */
export function toInquiry(evening, locale) {
  return {
    intent: "venue_partnership",
    format: formFormats[evening.format],
    guests: formGuests[evening.guests],
    timing: phrases[locale].timing[evening.day],
    idea: phrases[locale].idea(lowerFirst(summarize(evening, locale))),
  };
}
