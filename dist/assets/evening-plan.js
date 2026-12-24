// Builds the example running order for /evening and /it/serata.
// It is an illustration, not a record of a past event, a booking or a quotation.
// What YMG does stays within the published service and fee guide
// (docs/collateral/source/partnership-guide-copy.mjs).
// Italian copy: edited 24 December 2026, not yet reviewed by a native speaker (#102).

const at = (hours, minutes = 0) => hours * 60 + minutes;
const schedule = {
  rooftop: { setup: at(16, 30), briefing: at(18), doors: at(18, 30), heart: at(19, 30), finish: at(21, 30) },
  music: { setup: at(17), briefing: at(19), doors: at(19, 30), heart: at(20, 30), finish: at(22) },
  supper: { setup: at(17), briefing: at(19), doors: at(19, 30), heart: at(20, 15), finish: at(22) },
  wine: { setup: at(17), briefing: at(18, 30), doors: at(19), heart: at(19, 30), finish: at(21, 30) },
};
// Larger rooms need a longer set-up; midweek nights end half an hour sooner.
const extraSetup = { "under-30": 0, "30-60": 0, "60-100": 30, "100-plus": 60 };
const lastPart = { talk: 90, dance: 150 };

const clock = minutes => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Each moment: [title, what guests experience, what YMG does, what the venue's team does].
const copy = {
  en: {
    setup: ["The room takes shape", "Not here yet.", "Meet the suppliers, oversee the set-up and run the sound check.", "Let us in, show us power and access, and carry on with your usual prep."],
    briefing: ["Everyone knows the plan", "On their way.", "Walk your team through the running order and who handles what.", "Join a short briefing before service."],
    doors: {
      rooftop: ["The first glass outside", "Arrive to a drink and the view.", "Welcome people, watch the flow and keep the music low enough to talk.", "Serve the welcome drink and run the bar your way."],
      music: ["Doors open", "Find a drink and a good spot while the room warms up.", "Welcome people, set the soundtrack and get the artists ready.", "Run the bar your way."],
      supper: ["An aperitivo, then the table", "Meet over an aperitivo before finding their seats.", "Welcome people, help them to their seats and watch the time for the kitchen.", "Serve the aperitivo and finish in the kitchen."],
      wine: ["The first pour", "Settle in with a first glass and a word about the evening.", "Welcome people and introduce the evening.", "Pour the first wine and prepare the plates."],
    },
    heart: {
      rooftop: ["Plates start to travel", "Share generous plates as the music picks up.", "Pace the music with the kitchen and keep the terrace flowing.", "Send food out in waves and look after the tables."],
      music: ["The first set", "Gather for the live set or DJ that gives the night its character.", "Look after the artists, the sound and the timings.", "Keep the bar moving and clear between sets."],
      supper: ["Dinner is served", "Share a menu made for the evening, with time to talk between courses.", "Fit music and introductions around the kitchen, not over it.", "Cook and serve the menu we agreed, at your pace."],
      wine: ["Course by course", "Taste each wine beside the plate chosen for it.", "Coordinate whoever presents the wines and keep the courses on time.", "Pour, plate and share what you know about each bottle."],
    },
    finish: {
      talk: ["The night slows down", "Stay for one more glass while the conversation takes over.", "Soften the music and let people leave in their own time.", "Take last orders as you normally would."],
      dance: ["The floor opens", "Move from the table to the dance floor.", "Clear the space with your team, bring in the DJ and watch the volume.", "Switch to bar service and help move the tables we agreed."],
    },
    close: ["Goodnight", "Head home with a proper goodbye.", "See the suppliers out and hand the room back to you.", "Close up as usual."],
    size: {
      "under-30": "With fewer than 30 guests, one long table or a corner of the room can be enough, and the rest of your service may carry on around it.",
      "30-60": "With 30–60 guests, the night feels like an event, yet one bar and one welcome point can usually look after it.",
      "60-100": "With 60–100 guests, set-up starts earlier, and we plan staggered arrivals and a possible second service point.",
      "100-plus": "With more than 100 guests, set-up starts earlier still, and capacity, safety and staffing are settled before anything else.",
    },
    day: {
      midweek: "Midweek suits a room with space to fill, so this version ends half an hour sooner than at the weekend.",
      weekend: "A weekend night sits beside your regular trade, so we first agree which part of the venue it uses.",
    },
  },
  it: {
    setup: ["Lo spazio prende forma", "Non sono ancora arrivati.", "Accogliamo i fornitori, seguiamo l’allestimento e facciamo il sound check.", "Ci apre, ci indica accessi e prese elettriche e prosegue con i preparativi di sempre."],
    briefing: ["Tutti sanno cosa fare", "Sono in arrivo.", "Ripassiamo con il tuo staff la scaletta e chi si occupa di cosa.", "Partecipa a un breve incontro prima del servizio."],
    doors: {
      rooftop: ["Il primo calice all’aperto", "Li aspettano un drink di benvenuto e il panorama.", "Accogliamo gli ospiti, seguiamo gli arrivi e teniamo la musica a un volume che lasci parlare.", "Serve il drink di benvenuto e gestisce il bar come sempre."],
      music: ["Si aprono le porte", "Prendono da bere e si sistemano mentre l’atmosfera si scalda.", "Accogliamo gli ospiti, curiamo il sottofondo musicale e ci assicuriamo che gli artisti siano pronti.", "Gestisce il bar come sempre."],
      supper: ["Un aperitivo, poi a tavola", "Fanno conoscenza davanti a un aperitivo, prima di accomodarsi.", "Accogliamo gli ospiti, li accompagniamo al loro posto e teniamo d’occhio i tempi della cucina.", "Serve l’aperitivo mentre in cucina si ultimano i piatti."],
      wine: ["Il primo calice", "Si accomodano, ricevono il primo calice e scoprono il programma della serata.", "Accogliamo gli ospiti e presentiamo la serata.", "Versa il primo vino e prepara i piatti."],
    },
    heart: {
      rooftop: ["Arrivano i piatti", "Condividono piatti generosi mentre la musica prende ritmo.", "Regoliamo la musica sui tempi della cucina e teniamo liberi i passaggi in terrazza.", "Fa uscire i piatti un po’ alla volta e segue i tavoli."],
      music: ["Il primo set", "Si avvicinano per il live o il DJ set che dà carattere alla serata.", "Seguiamo gli artisti, l’audio e i tempi.", "Continua il servizio al bar e sparecchia tra un set e l’altro."],
      supper: ["La cena è servita", "Condividono un menù pensato per la serata, con il tempo per chiacchierare tra una portata e l’altra.", "Adattiamo musica e presentazioni ai tempi della cucina, mai il contrario.", "Cucina e serve il menù concordato, con i suoi ritmi."],
      wine: ["Una portata dopo l’altra", "Assaggiano ogni vino con il piatto scelto per accompagnarlo.", "Coordiniamo chi presenta i vini e rispettiamo i tempi delle portate.", "Serve vini e piatti e racconta ogni bottiglia."],
    },
    finish: {
      talk: ["La serata rallenta", "Restano per un ultimo calice, tra una chiacchiera e l’altra.", "Abbassiamo la musica e lasciamo a tutti il tempo di salutarsi.", "Prende le ultime ordinazioni, come sempre."],
      dance: ["Si apre la pista", "Lasciano i tavoli per la pista da ballo.", "Con il tuo staff liberiamo lo spazio, poi diamo il via al DJ e teniamo sotto controllo il volume.", "Aiuta a spostare i tavoli, come concordato, e prosegue con il servizio al bar."],
    },
    close: ["Buonanotte", "Tornano a casa dopo i saluti, senza fretta.", "Seguiamo l’uscita dei fornitori e ti riconsegniamo gli spazi.", "Chiude come ogni sera."],
    size: {
      "under-30": "Con meno di 30 ospiti può bastare un’unica tavolata o un angolo riservato, e il resto del servizio può proseguire come sempre.",
      "30-60": "Con 30–60 ospiti la serata ha già il respiro di un evento, ma di solito bastano un bar e un punto di accoglienza.",
      "60-100": "Con 60–100 ospiti l’allestimento inizia prima e prevediamo arrivi scaglionati ed eventualmente un secondo punto di servizio.",
      "100-plus": "Con oltre 100 ospiti l’allestimento inizia ancora prima; capienza, sicurezza e personale sono i primi punti da definire.",
    },
    day: {
      midweek: "In settimana gli spazi sono spesso più liberi. Questo esempio finisce mezz’ora prima rispetto al weekend.",
      weekend: "Nel weekend la serata convive con la tua clientela abituale: per prima cosa concordiamo quali spazi usare.",
    },
  },
};

export function buildEvening(evening, locale) {
  const text = copy[locale];
  const times = schedule[evening.format];
  const close = times.finish + lastPart[evening.finish] - (evening.day === "midweek" ? 30 : 0);
  const moment = (minutes, [title, guests, ymg, team]) => ({ time: clock(minutes), title, guests, ymg, team });
  return {
    moments: [
      moment(times.setup - extraSetup[evening.guests], text.setup),
      moment(times.briefing, text.briefing),
      moment(times.doors, text.doors[evening.format]),
      moment(times.heart, text.heart[evening.format]),
      moment(times.finish, text.finish[evening.finish]),
      moment(close, text.close),
    ],
    notes: [text.size[evening.guests], text.day[evening.day]],
  };
}
