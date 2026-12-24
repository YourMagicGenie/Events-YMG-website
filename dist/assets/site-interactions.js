import { sendEventsInquiry } from "./inquiry-client.js";
import { messages } from "./i18n.js";
import { startEventsMetrics } from "./metrics-client.js";
import { fromToken, toInquiry, toToken } from "./evening-choices.js";

void startEventsMetrics();

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const deck = document.getElementById("concept-deck");
if (deck) {
  const cards = [...deck.querySelectorAll(".concept")];
  const previous = document.getElementById("deck-previous");
  const next = document.getElementById("deck-next");
  const status = document.getElementById("deck-status");
  let statusTimer;

  const updateDeckState = () => {
    const atStart = deck.scrollLeft <= 4;
    const atEnd = deck.scrollLeft + deck.clientWidth >= deck.scrollWidth - 2;
    previous.setAttribute("aria-disabled", String(atStart));
    next.setAttribute("aria-disabled", String(atEnd));
    const deckLeft = deck.getBoundingClientRect().left;
    const firstVisible = cards.findIndex(card => card.getBoundingClientRect().right > deckLeft + 2);
    // Safari resizes the window whenever its toolbar collapses; rewriting the same
    // text would make the live region announce it again.
    const position = messages.formatStatus(Math.max(firstVisible, 0) + 1, cards.length);
    if (status.textContent !== position) status.textContent = position;
  };

  // Only arrow keys pressed inside a card move focus to the next one. Safari does
  // not focus a tapped button, so the arrows must not rely on activeElement.
  const moveDeck = (direction, currentCard = null) => {
    if (currentCard) {
      const currentIndex = cards.indexOf(currentCard);
      const target = cards[currentIndex + direction];
      if (!target) return;
      target.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "nearest", inline: "start" });
      target.querySelector("[data-concept]").focus({ preventScroll: true });
      return;
    }

    const cardWidth = cards[0]?.getBoundingClientRect().width || deck.clientWidth * 0.8;
    const gap = Number.parseFloat(getComputedStyle(deck).columnGap) || 0;
    deck.scrollBy({ left: direction * (cardWidth + gap), behavior: reduceMotion() ? "auto" : "smooth" });
  };

  previous.addEventListener("click", () => {
    if (previous.getAttribute("aria-disabled") !== "true") moveDeck(-1);
  });
  next.addEventListener("click", () => {
    if (next.getAttribute("aria-disabled") !== "true") moveDeck(1);
  });
  deck.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    moveDeck(event.key === "ArrowRight" ? 1 : -1, event.target.closest(".concept"));
  });
  deck.addEventListener("scroll", () => {
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(updateDeckState, 120);
  }, { passive: true });
  window.addEventListener("resize", updateDeckState);
  updateDeckState();
}

const intent = document.getElementById("intent");
const business = document.getElementById("business");
const businessLabel = document.getElementById("business-label");
const businessHelp = document.getElementById("business-help");
const ideaLabel = document.getElementById("idea-label");
const idea = document.getElementById("idea");
const format = document.getElementById("format");
const pathCopy = messages.turnstileLanguage === "it" ? {
  businessInitial: "Seleziona prima il tipo di richiesta",
  businessPlaceholder: "Scegli il tipo di richiesta per adattare questo campo",
  businessHelpInitial: "",
  venueLabel: "Locale o location *",
  venuePlaceholder: "Nome del locale o della location",
  venueHelp: "Il locale o la location della serata.",
  companyLabel: "Azienda o team *",
  companyPlaceholder: "Nome dell’azienda o del team",
  companyHelp: "L’azienda o il team per cui organizzi.",
  privateLabel: "Location preferita (facoltativa)",
  privatePlaceholder: "Aggiungila solo se l’hai già scelta",
  privateHelp: "Nessuna location ancora? Va bene.",
  ideaInitialLabel: "Raccontaci cosa hai in mente",
  ideaInitialPlaceholder: "Dopo aver scelto il tipo di richiesta, puoi aggiungere qualche dettaglio…",
  venueIdeaLabel: "Parlaci della tua location e dell’evento che vorresti creare",
  venueIdeaPlaceholder: "Spazio, ospitalità, musica e ospiti che vorresti accogliere…",
  companyIdeaLabel: "Cosa vorresti offrire al tuo team o ai tuoi ospiti?",
  companyIdeaPlaceholder: "Obiettivo dell’incontro, partecipanti, atmosfera o programma…",
  privateIdeaLabel: "Cosa festeggi e che tipo di serata immagini?",
  privateIdeaPlaceholder: "Occasione, ospiti, atmosfera o dettagli che vorresti condividere…",
  defaults: {
    venue_partnership: "Let’s explore a partnership",
    corporate_event: "Corporate Social",
    private_celebration: "Private celebrations",
  },
} : {
  businessInitial: "Choose an inquiry type",
  businessPlaceholder: "Choose an inquiry type",
  businessHelpInitial: "",
  venueLabel: "Venue or hospitality business *",
  venuePlaceholder: "Name of your venue or hospitality business",
  venueHelp: "The venue you’d like to work with.",
  companyLabel: "Company or team *",
  companyPlaceholder: "Name of your company or group",
  companyHelp: "The company or group it’s for.",
  privateLabel: "Preferred venue or location (optional)",
  privatePlaceholder: "If you already know...",
  privateHelp: "No venue yet? That’s fine.",
  ideaInitialLabel: "Tell us what you have in mind",
  ideaInitialPlaceholder: "Choose an inquiry type, then add any details that would help…",
  venueIdeaLabel: "Tell us about your venue and the event you want to create",
  venueIdeaPlaceholder: "Your setting, hospitality, music and the guests you would like to welcome…",
  companyIdeaLabel: "What would you like your team or guests to experience?",
  companyIdeaPlaceholder: "The purpose of the gathering, attendees, atmosphere or programme…",
  privateIdeaLabel: "What are you celebrating, and what kind of evening do you have in mind?",
  privateIdeaPlaceholder: "The occasion, guests, atmosphere or any details you would like to share…",
  defaults: {
    venue_partnership: "Let’s explore a partnership",
    corporate_event: "Corporate Social",
    private_celebration: "Private celebrations",
  },
};

let previousIntent = "";
// The format starts neutral (#133). A type-specific default is applied only
// until the visitor picks, clears or prefills a format themselves.
let formatChosen = false;
const updateInquiryPath = () => {
  const selected = intent?.value || "";
  if (previousIntent && previousIntent !== selected) business.value = "";
  business.disabled = !selected;
  business.required = selected === "venue_partnership" || selected === "corporate_event";
  if (!selected) {
    businessLabel.textContent = pathCopy.businessInitial;
    business.placeholder = pathCopy.businessPlaceholder;
    businessHelp.textContent = pathCopy.businessHelpInitial;
    ideaLabel.textContent = pathCopy.ideaInitialLabel;
    idea.placeholder = pathCopy.ideaInitialPlaceholder;
  } else if (selected === "venue_partnership") {
    businessLabel.textContent = pathCopy.venueLabel;
    business.placeholder = pathCopy.venuePlaceholder;
    businessHelp.textContent = pathCopy.venueHelp;
    ideaLabel.textContent = pathCopy.venueIdeaLabel;
    idea.placeholder = pathCopy.venueIdeaPlaceholder;
  } else if (selected === "corporate_event") {
    businessLabel.textContent = pathCopy.companyLabel;
    business.placeholder = pathCopy.companyPlaceholder;
    businessHelp.textContent = pathCopy.companyHelp;
    ideaLabel.textContent = pathCopy.companyIdeaLabel;
    idea.placeholder = pathCopy.companyIdeaPlaceholder;
  } else {
    businessLabel.textContent = pathCopy.privateLabel;
    business.placeholder = pathCopy.privatePlaceholder;
    businessHelp.textContent = pathCopy.privateHelp;
    ideaLabel.textContent = pathCopy.privateIdeaLabel;
    idea.placeholder = pathCopy.privateIdeaPlaceholder;
  }
  if (selected && !formatChosen) format.value = pathCopy.defaults[selected];
  previousIntent = selected;
};

intent?.addEventListener("change", updateInquiryPath);
updateInquiryPath();

format?.addEventListener("change", () => {
  formatChosen = true;
});

document.querySelectorAll("[data-concept]").forEach(button => {
  button.addEventListener("click", () => {
    if (button.dataset.intent) {
      intent.value = button.dataset.intent;
      intent.dispatchEvent(new Event("change", { bubbles: true }));
    }
    format.value = button.dataset.concept;
    formatChosen = true;
    document.getElementById("inquire").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
    format.focus({ preventScroll: true });
  });
});

document.querySelectorAll("[data-inquiry-intent]").forEach(link => {
  link.addEventListener("click", () => {
    intent.value = link.dataset.inquiryIntent;
    intent.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

// An evening pictured on /evening or /it/serata arrives in the link's # part.
const pictured = location.hash.startsWith("#evening=") ? fromToken(location.hash.slice("#evening=".length)) : null;
if (pictured) {
  const italian = messages.turnstileLanguage === "it";
  const inquiry = toInquiry(pictured, italian ? "it" : "en");
  intent.value = inquiry.intent;
  intent.dispatchEvent(new Event("change", { bubbles: true }));
  format.value = inquiry.format;
  formatChosen = true;
  document.getElementById("guests").value = inquiry.guests;
  document.getElementById("timing").value = inquiry.timing;
  idea.value = inquiry.idea;

  const note = document.createElement("p");
  note.className = "evening-note";
  const back = document.createElement("a");
  back.href = `${italian ? "/it/serata" : "/evening"}#${toToken(pictured)}`;
  back.textContent = italian ? "Torna alla tua serata" : "Back to your evening";
  note.append(italian
    ? "La serata che hai immaginato è già nel modulo. Aggiungi nome, email e il nome del locale o della location. Puoi modificare tutto. "
    : "The evening you pictured is already in the form. Add your name, email and venue, and change anything you like. ", back);
  document.getElementById("inquire-title").after(note);

  const section = document.getElementById("inquire");
  history.replaceState(null, "", "#inquire");
  section.scrollIntoView({ behavior: "instant" });
  section.focus({ preventScroll: true });
}

const form = document.getElementById("brief");
if (form) {
  const feedback = document.getElementById("form-feedback");
  const verificationFrame = document.getElementById("turnstile-widget");
  const showVerification = needsVerification => {
    verificationFrame.dataset.verified = String(!needsVerification);
  };
  showVerification(true);
  const submit = document.getElementById("submit-inquiry");
  const submitLabel = submit.querySelector(".submit-label");
  let challengeReady = false;
  let turnstileToken = "";
  let widgetId = null;
  let submitting = false;
  // Turnstile re-verifies and expires on its own after a send. The result, and
  // its email link, stays until the visitor sends again.
  let showingResult = false;
  const setVerificationFeedback = (...args) => {
    if (!showingResult) setFeedback(...args);
  };
  let validationFeedback = null;
  let currentFeedback = { message: feedback.textContent, state: "", mail: false };

  // Fallback states put a plain mailto link (no prefilled subject, body or
  // visitor data) inside the status itself, so it can be tapped or tabbed to.
  const contactEmail = "hello@ymgconsultingservices.com";
  const renderFeedback = ({ message, state, mail }) => {
    currentFeedback = { message, state, mail };
    feedback.dataset.state = state;
    if (!mail) {
      feedback.textContent = message;
      return;
    }
    const link = document.createElement("a");
    link.className = "form-feedback-mail";
    link.href = `mailto:${contactEmail}`;
    link.textContent = contactEmail;
    const at = message.indexOf(contactEmail);
    if (at >= 0) feedback.replaceChildren(message.slice(0, at), link, message.slice(at + contactEmail.length));
    else feedback.replaceChildren(`${message} `, link);
  };

  const hasInvalidFields = () => Boolean(form.querySelector('[aria-invalid="true"]:not(:disabled)'));
  const setFeedback = (message, state = "", { mail = false } = {}) => {
    if (validationFeedback) {
      validationFeedback = { message, state, mail };
      if (hasInvalidFields()) return;
    }
    renderFeedback({ message, state, mail });
  };
  const showInvalidFields = () => {
    if (!validationFeedback) validationFeedback = currentFeedback;
    renderFeedback({ message: messages.invalidFields, state: "error", mail: false });
  };
  const restoreFeedbackIfValid = () => {
    if (hasInvalidFields() || !validationFeedback) return;
    const previous = validationFeedback;
    validationFeedback = null;
    setFeedback(previous.message, previous.state, { mail: previous.mail });
  };
  const updateFieldValidity = event => {
    const control = event.target;
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)) return;
    // The Worker trims text, so a field holding only spaces counts as empty here too.
    if (event.type === "change" && control instanceof HTMLInputElement && !control.value.trim()) control.value = "";
    if (!control.disabled && control.validity.valid) control.removeAttribute("aria-invalid");
    restoreFeedbackIfValid();
  };

  form.addEventListener("invalid", event => {
    const control = event.target;
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)) return;
    control.setAttribute("aria-invalid", "true");
    showInvalidFields();
  }, true);
  form.addEventListener("input", updateFieldValidity);
  form.addEventListener("change", updateFieldValidity);
  intent?.addEventListener("change", () => {
    if (business.disabled || !business.required || business.validity.valid) business.removeAttribute("aria-invalid");
    restoreFeedbackIfValid();
  });

  const loadTurnstile = (timeoutMs = 20000) => new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const callbackName = "ymgEventsTurnstileLoaded";
    const timer = setTimeout(() => {
      delete window[callbackName];
      reject(new Error(messages.turnstileLoadError));
    }, timeoutMs);
    window[callbackName] = () => {
      clearTimeout(timer);
      delete window[callbackName];
      resolve(window.turnstile);
    };
    const script = document.createElement("script");
    script.src = `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      clearTimeout(timer);
      delete window[callbackName];
      reject(new Error(messages.turnstileLoadError));
    };
    document.head.appendChild(script);
  });

  const configureForm = async () => {
    try {
      const response = await fetch("/api/events/config", {
        method: "GET", credentials: "same-origin", cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json" },
      });
      const config = await response.json();
      if (!response.ok || config.ready !== true || !config.siteKey) throw new Error(messages.serviceUnavailable);
      const turnstile = await loadTurnstile();
      setFeedback(messages.turnstileCheck);
      widgetId = turnstile.render("#turnstile-widget", {
        sitekey: config.siteKey,
        action: config.action === "assessment" ? "assessment" : "events_inquiry",
        language: messages.turnstileLanguage,
        callback: token => {
          turnstileToken = token;
          challengeReady = true;
          showVerification(false);
          submit.disabled = false;
          setVerificationFeedback(messages.turnstileReady);
        },
        "expired-callback": () => {
          turnstileToken = "";
          showVerification(true);
          challengeReady = false;
          submit.disabled = true;
          setVerificationFeedback(messages.turnstileExpired, "error");
        },
        "error-callback": () => {
          turnstileToken = "";
          showVerification(true);
          challengeReady = false;
          submit.disabled = true;
          setVerificationFeedback(messages.turnstileError, "error", { mail: true });
        },
      });
    } catch {
      challengeReady = false;
      submit.disabled = true;
      setFeedback(messages.formUnavailable, "error", { mail: true });
    }
  };

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitting) return;
    if (!turnstileToken) {
      setFeedback(messages.turnstileRequired, "error");
      return;
    }

    submitting = true;
    showingResult = false;
    const sentFromButton = document.activeElement === submit;
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    submitLabel.textContent = messages.sending;
    setFeedback(messages.sending);
    try {
      await sendEventsInquiry(new FormData(form), turnstileToken);
      setFeedback(messages.accepted, "success");
    } catch {
      setFeedback(messages.failed, "error", { mail: true });
    } finally {
      submitting = false;
      showingResult = true;
      // Disabling the button dropped its focus; continue at the result instead.
      if (sentFromButton && [document.body, submit].includes(document.activeElement)) feedback.focus();
      form.removeAttribute("aria-busy");
      submitLabel.textContent = messages.submit;
      turnstileToken = "";
      challengeReady = false;
      showVerification(true);
      submit.disabled = true;
      if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
    }
  });

  configureForm();
}
