# Italian editorial review — 11 November 2026

Owner authorizes an independent editorial pass and requests escalation only for business decisions. Reviewed Italian homepage, metadata/alt/ARIA labels, privacy, form labels, dynamic path prompts and feedback, and the approved one-page PDF.

Corrections: replaced literal “Archi dal vivo sul ritmo”, awkward “un set più tardi”, untranslated carousel “slide”, and unnecessary business jargon such as “brief”, “food & beverage”, “indoor”, “perimetro”, “concept e percorso degli ospiti”, and “ospitalità e flussi”. Kept familiar Italian event terms such as format, DJ set, location and budget. Preserved all form option values/API identifiers and factual, qualified offer language. Privacy copy retains equivalent substantive meaning in both languages. The owner-approved PDF reads coherently and was visually inspected; no regeneration was needed.

The brochure link is understated, sits within the partnership-offer section, identifies Italian / one page / PDF in both languages, and has a keyboard focus treatment and 44px target. No signup or tracking is introduced.

## Commercial terms for owner decision, not editorial blockers

- **“Produzione eventi”**: current copy describes planning and coordinating roles/suppliers by agreement. Confirm whether the public offer should be described as full event production or more narrowly event design/coordination. No guaranteed staffing, permits, catering supply or all-inclusive service was added.
- **“Biglietteria”**: current copy offers a proposal agreed per event. Decide who will be the seller/merchant for each actual event (venue, YMG or a ticket provider) before a ticket-sales flow or fixed revenue model is published. The current site makes no such commitment.

No new price, revenue split, response deadline, supplier availability, attendance guarantee, sales guarantee or registered event-agency claim has been introduced.

# Italian transcreation audit (#102) — 14 November 2026

Scope: every Italian string on `/it/`, `/it/privacy.html` and `/it/404.html`, including metadata, alt text, ARIA labels, placeholders, the dynamic form copy in `dist/assets/site-interactions.js`, and the status messages in `dist/assets/i18n.js`. **The Italian partnership PDF is excluded for now at the owner's request** (it will follow with #101). Worker error strings in `src/form-handler.js` are English-only but are never shown to visitors (the client always shows its own localized message), so they are not a leak.

This is an editorial pass by Claude, **not a review by a native Italian speaker**. Please have a native speaker read it before treating it as final.

| Area | English intent | Previous Italian | New Italian | Why |
|---|---|---|---|---|
| Hero band | Event production · Genova | Collaborazioni con location · Eventi · Genova, Italia | Produzione eventi · Genova, Italia | Matches EN and the accepted term *Produzione eventi* (#74) |
| Hero lede | thoughtful hospitality, distinctive music | ospitalità curata, musica distintiva | ospitalità attenta, musica scelta con cura | "musica distintiva" is a calque |
| Intro | one unified experience | riuniti in un’unica squadra | riuniti in un’unica esperienza | Location and music can't form a "squadra" |
| Rooftop card | golden-hour aperitivo | all’ora d’oro | al tramonto | "ora d’oro" is photography jargon |
| Private card | intimate gatherings | incontri intimi | feste tra pochi intimi | "incontri intimi" reads as romantic/sexual |
| Supper card | delight and surprise the senses… room for conversation and laughter | deliziare e sorprendere i sensi… spazio per la conversazione e le risate | sorprendere il palato… tutto il tempo per chiacchierare e ridere insieme | Less florid, more natural |
| Card CTAs | Plan a … | Progetta … | Organizza … | "Progettare" sounds technical for a guest |
| Partnerships pitch | tailored to your target demographic | su misura per il tuo pubblico di riferimento | pensata per il pubblico che vuoi attirare | Avoids repeating "su misura" from the heading; less marketing jargon |
| Partnership 01 | Decide who… we design | Decidi chi… progettiamo… portarli | Tu scegli chi… noi progettiamo… portarlo | Clear subject split; agreement with "chi" |
| Partnership 02 | Every venue requires a unique touch | Ogni location ha bisogno di un tocco unico | Ogni locale merita un tocco che lo distingua | Removes repeated "location"/"unico" |
| Founder bio | Current two-paragraph EN bio | Older one-paragraph bio with different facts | Translation of the current EN bio, same two paragraphs | Factual symmetry with EN |
| Form eyebrow | Start a conversation | Iniziamo una conversazione | Parliamone | Natural Italian |
| Inquiry type | Choose the path that best fits | Scegli il percorso più adatto | Seleziona un’opzione | "percorso" is a calque of "path" |
| Venue option/field | venue or hospitality partnership | location o attività ricettiva | locale o location | *Attività ricettiva* means hotels/B&Bs, not bars and venues |
| Name placeholder | — | Come possiamo chiamarti? | Es. Giulia Rossi | The label asks for first and last name |
| Email placeholder | — | tu@esempio.it | nome@esempio.it | Italian convention |
| Format field | Which style interests you? / Any format | Quale stile… / Nessun formato specifico | Quale format… / Nessuno in particolare, accetto proposte | One term ("format") used consistently across the site |
| Format status | Selected event format | Formato selezionato / Rimuovi il formato | Format selezionato / Rimuovi il format | Same consistency |
| Accepted status | accepted for processing (not proof of delivery) | accettata per l’elaborazione | Il sistema di invio ha preso in carico la tua richiesta | Natural wording; still means "accepted", not "delivered" (#30) |
| Footer tagline | Venue partnerships & event production | … · Genova, Italia | Collaborazioni con location e produzione eventi | Matches EN; Genova stays in the legal line |
| Privacy share alt | — | L’eleganza ha un lato notturno | YMG Events — Eventi a Genova. | Old luxury tagline no longer on the card (same fix in EN) |
| Privacy §3 | — | email di risposta; servizio autenticato Google Apps Script invia | indirizzo email per la risposta; servizio Google Apps Script autenticato inoltra | Word order and precision |

Kept on purpose: the owner-approved headline, *Contatti* as the header CTA, *Live di sera*, *format*, *DJ set*, *location* and *budget* (all normal in Italian event marketing), and the Italian-only footer inquiry link (a test pins it; the EN removal was an EN-only decision). Form option `value` attributes and API identifiers are unchanged.

# Italian editorial pass (#102) — 24 November 2026

Claude proposed the edits below from a reading of the whole Italian site, the form states and the guide. The owner approved each one before it was applied. This is still **not a review by a native Italian speaker**. The full proposal list and the guide's before/after table are in `docs/collateral/partnership-guide.md`.

| Where | Before | After |
|---|---|---|
| Hero eyebrow | Produzione eventi · Genova, Italia | Realizzazione eventi · Genova, Italia (matches the guide) |
| Footer tagline | …e produzione eventi | …e realizzazione eventi |
| Rooftop card | …colonna sonora su misura per i tuoi gusti | …colonna sonora che rispecchia i tuoi gusti |
| Rooftop CTA | Esplora una serata in terrazza | Organizza una serata in terrazza |
| Wine card | Vini selezionati abbinati… | Vini selezionati, abbinati… |
| Partnership 01 | …capace di portarlo da te | …che lo porti da te |
| Founder heading | Conosci Dante David. | Ti presentiamo Dante David. |
| Meta description | Attività, feste ed eventi a Genova. | Feste, serate ed eventi a Genova. |
| Venue message label | Raccontaci della location… | Parlaci della tua location… |
| Company field | Azienda o gruppo (label, placeholder, help) | Azienda o team |
| No-JS clear button | Rimuovi il formato selezionato | Rimuovi il format selezionato |
| 404 eyebrow | Questo percorso è terminato | Qui la strada si interrompe |
| Privacy §3 | formato scelto | format scelto |
| Privacy §3 | Evita dati sensibili e… | Evita di inserire dati sensibili o… |
| Privacy §3 | La conferma del modulo indica l’accettazione per l’elaborazione… | Il messaggio di conferma indica che la richiesta è stata presa in carico, non che sia già arrivata in casella. |
| Privacy §4 | Google fornisce posta e servizio di consegna. | Google fornisce la posta elettronica e il servizio di inoltro. |

Declined or not marked: a shorter disabled-field placeholder (too long to read in the field), a rewording of the Turnstile "expired" message, "Data o periodo indicativo", and adding "…e coordiniamo chi lo realizza" to the guide subtitle. Form option values and API identifiers are unchanged. The privacy date stays 14 November 2026, because these edits reword the notice without changing what it says.

# Italian editorial pass (#102) — 27 November 2026

Scope: the Italian copy added by #134 (offer band and buyer routes) and the `.concepts-intro` paragraph moved by #155. Claude proposed the edits below; the owner approved all seven before they were applied. This is still **not a review by a native Italian speaker**.

| # | Where | Before | After | Why |
|---|---|---|---|---|
| P1 | Concepts intro | organizzazione e produzione di eventi | organizzazione e realizzazione di eventi | Matches the hero, footer and offer eyebrow |
| P2 | Venue route | Una serata commissionata per il tuo pubblico | Una serata su commissione per il tuo pubblico | "commissionata" reads as a calque |
| P3 | Venue route | con briefing per lo staff | con indicazioni chiare per il tuo staff | Avoids the Anglicism "briefing" |
| P4 | Company CTA | Contattaci per un’azienda | Contattaci per un evento aziendale | The old wording was ambiguous |
| P5 | Private route | un piano condiviso … qualcuno che gestisce la giornata | un piano che approvi tu … qualcuno che lo gestisca il giorno stesso | Clearer who decides and when |
| P6 | Next step | Cosa succede dopo: | Come si procede: | More natural |
| P7 | Offer intro | Spazio, ospitalità e intrattenimento diventano un piano concreto; poi coordiniamo le persone che lo realizzano. | Location, accoglienza e intrattenimento in un unico piano concreto; poi coordiniamo chi lo mette in pratica. | Less literal; echoes the band heading |

Not changed: the venue partnership guide PDF still uses "Spazio, ospitalità…" and "Una serata commissionata…" in its own copy; it is a separate, owner-approved asset.

# Search metadata (#137) — 27 November 2026

The Italian homepage title, description, `og:` and `twitter:` text now reuse wording already on the page and approved in #102, so a native reader has nothing new to learn. Only the order of the words changed for search results.

| Field | Before | Now | Source on the page |
| --- | --- | --- | --- |
| Title | YMG Events — Eventi a Genova | Organizzazione e realizzazione eventi a Genova — YMG Events | Offer band heading |
| Description | Feste, serate ed eventi a Genova. Raccontaci cosa hai in mente. | Organizzazione e realizzazione eventi a Genova per location, aziende e privati: un unico piano, un unico referente e una chiamata conoscitiva gratuita. | Offer band, the three buyer routes and "Come si procede" |

The share images and their alt text are unchanged: the alt text describes the words in the image, which still say "Eventi a Genova".

# Example evening page (#102) — 23 December 2026

**Superseded in part by the 24 December pass below.** **New Italian copy, not reviewed by a native Italian speaker, and not yet read by the owner.** Please include it in the native review of the site.

| Where | File |
| --- | --- |
| Page text, headings, questions and metadata on `/it/serata` | `dist/it/serata.html` |
| The running order: moments, who does what, notes on size and day | `dist/assets/evening-plan.js` (`it`) |
| Choice labels, the summary line and the sentence placed in the inquiry form | `dist/assets/evening-choices.js` (`it`) |
| "Link copiato…" messages | `dist/assets/evening-page.js` |
| Homepage link and the note above the form | `dist/it/index.html`, `dist/assets/site-interactions.js` |

Wording already approved elsewhere is reused where it fits: the format names, "chiamata conoscitiva gratuita", "tariffa e attività incluse" and the guide's list of points agreed in writing.

# Example evening page, editorial pass (#102) — 24 December 2026

Claude's edits to the page above, before the January outreach links to it. **Still not reviewed by a native Italian speaker.** "Confirm" marks the lines where a native ear matters most.

**Main change: "nel tuo locale" → "nei tuoi spazi".** *Locale* suggests a bar or club. The page is also for hotels, historic buildings and terraces, so it now says *spazi*, and *sala* is gone where the evening may be outdoors.

| Where | Before | After | Why | Confirm |
| --- | --- | --- | --- | --- |
| Title, heading, share preview | Immagina una serata nel tuo locale | Immagina una serata nei tuoi spazi | See above | Yes |
| Line above the heading | Per location e locali di Genova | Per hotel e location di Genova | Names hotels | |
| Search and share description | Scegli il format, il numero di ospiti e il finale e guarda come potrebbe svolgersi una serata nel tuo locale a Genova: ospiti, il nostro lavoro e il tuo staff. | Scegli format, ospiti e finale: scopri come potrebbe svolgersi, ora per ora, una serata nei tuoi spazi a Genova e chi si occupa di cosa. | The old list at the end did not hold together | |
| Introduction | Fai quattro scelte e guarda… cosa vivono gli ospiti… cosa resta al tuo staff | Rispondi a quattro domande e scopri… cosa trovano gli ospiti… cosa fa il tuo staff | "Fai scelte" and "vivono" are calques | |
| Question 4 | In che momento della settimana? | Quando? | Shorter; the answers explain it | |
| Summary line | con finale tra chiacchiere / con finale in pista | si finisce chiacchierando / si finisce in pista | "Finale tra chiacchiere" is not idiomatic | Yes |
| Note on times | Gli orari veri dipendono dai tuoi orari di apertura, dalle licenze e dal vicinato | Gli orari definitivi si stabiliscono in base alle tue aperture, alle licenze e al vicinato | "Orari veri" is a calque; repeated "orari" | Yes |
| Set-up, title | La sala prende forma | Lo spazio prende forma | Works for a terrace | |
| Set-up, staff | …ci mostra prese e accessi e continua con la solita preparazione | …ci indica accessi e prese elettriche e prosegue con i preparativi di sempre | More precise | |
| Briefing, title | Tutti conoscono il programma | Tutti sanno cosa fare | More natural | |
| All welcomes, YMG | Accogliamo le persone | Accogliamo gli ospiti | Hospitality usage | |
| Terrace arrival, guests | Arrivano e trovano un drink e la vista | Li aspettano un drink di benvenuto e il panorama | "Trovano la vista" is a calque | |
| Terrace and music, bar | gestisce il bar a modo suo | gestisce il bar come sempre | "A modo suo" can sound like a criticism of the staff | |
| Music arrival, guests | …trovano il posto giusto mentre la sala si scalda | …si sistemano mentre l’atmosfera si scalda | The old line says the room gets hot | |
| Music arrival, YMG | …scegliamo il sottofondo e prepariamo gli artisti | …curiamo il sottofondo musicale e ci assicuriamo che gli artisti siano pronti | We do not "prepare" artists | |
| Dinner arrival, guests | Si conoscono davanti a un aperitivo prima di sedersi | Fanno conoscenza davanti a un aperitivo, prima di accomodarsi | "Si conoscono" also means they already know each other | |
| Dinner arrival, YMG | …le accompagniamo a tavola… | …li accompagniamo al loro posto… | Follows "ospiti"; avoids repeating the title | |
| Dinner arrival, staff | …completa la preparazione in cucina | …mentre in cucina si ultimano i piatti | More natural | |
| Wine arrival, guests | Si accomodano con un primo calice e due parole sulla serata | Si accomodano, ricevono il primo calice e scoprono il programma della serata | Clearer | |
| Terrace food, guests | Condividono porzioni generose mentre la musica sale | Condividono piatti generosi mentre la musica prende ritmo | "La musica sale" reads as louder | Yes |
| Terrace food, YMG | Accordiamo la musica ai tempi della cucina e teniamo viva la terrazza | Regoliamo la musica sui tempi della cucina e teniamo liberi i passaggi in terrazza | Says the actual job | |
| Live set, guests | Si raccolgono per il live… | Si avvicinano per il live… | "Raccogliersi" is solemn | |
| Live set, YMG | Seguiamo artisti, suono e tempi | Seguiamo gli artisti, l’audio e i tempi | Trade usage | |
| Live set, staff | Tiene attivo il bar… | Continua il servizio al bar… | Calque | |
| Dinner, guests | con il tempo di parlare | con il tempo per chiacchierare | Warmer | |
| Dinner, YMG | Inseriamo musica e presentazioni nei tempi della cucina, senza coprirli | Adattiamo musica e presentazioni ai tempi della cucina, mai il contrario | "Senza coprirli" did not make sense | Yes |
| Wine courses, staff | Versa, impiatta e racconta quello che sa di ogni bottiglia | Serve vini e piatti e racconta ogni bottiglia | "Quello che sa" undersells the staff | |
| Quiet ending, YMG | …lasciamo che ognuno vada via con calma | …lasciamo a tutti il tempo di salutarsi | Kinder | |
| Quiet ending, staff | Raccoglie gli ultimi ordini come al solito | Prende le ultime ordinazioni, come sempre | Restaurant usage | |
| Dancing, guests | Passano dalla tavola alla pista | Lasciano i tavoli per la pista da ballo | More natural | |
| Dancing, YMG | …controlliamo il volume | …teniamo sotto controllo il volume | Clearer order and wording | |
| Dancing, staff | Passa al servizio bar e aiuta a spostare i tavoli concordati | Aiuta a spostare i tavoli, come concordato, e prosegue con il servizio al bar | Moving tables is agreed, not the tables | |
| Close, guests | Tornano a casa dopo un vero saluto | Tornano a casa dopo i saluti, senza fretta | "Vero saluto" is a calque | Yes |
| Close, YMG | Salutiamo i fornitori e ti riconsegniamo la sala | Seguiamo l’uscita dei fornitori e ti riconsegniamo gli spazi | Says the actual job | |
| Under 30 | …un angolo della sala… può continuare intorno | …un angolo riservato… può proseguire come sempre | Works outdoors | |
| 30–60 | si respira già l’aria dell’evento | la serata ha già il respiro di un evento | Closer to the intent | Yes |
| Over 100 | …si definiscono prima di tutto il resto | …sono i primi punti da definire | "Prima" was repeated | |
| Midweek | c’è spesso più spazio in sala: questa versione… | gli spazi sono spesso più liberi. Questo esempio… | One did not follow from the other | |
| Weekend | quale parte del locale usare | quali spazi usare | See above | |
| In writing | …diritti musicali: tutto prima di iniziare la promozione | …diritti musicali si concordano prima di iniziare la promozione | The sentence had no verb | |
| Inquiry form, sentence filled in | Immaginata sul vostro sito: … | Idea dal vostro sito: … | "Immaginata" had no noun | |
| Inquiry form, note | Aggiungi nome, email e locale, e cambia quello che vuoi | Aggiungi nome, email e il nome del locale o della location. Puoi modificare tutto | Matches the field label | |
| Inquiry form, venue help | Il locale con cui vorresti collaborare | Il locale o la location della serata | A venue manager is entering their own venue | |

Also fixed: the footer logo on `/it/` and `/it/serata` opened the English homepage. It now opens `/it/`.

## Homepage lines for the owner or a native speaker to decide

Not changed, because the owner supplied or approved the current wording.

| Now | Possible wording | Why |
| --- | --- | --- |
| Per terrazze, locali e realtà dell’ospitalità | Per hotel, terrazze, ristoranti e locali | "Realtà dell’ospitalità" is jargon, and hotels are not named |
| La tua location. Su misura per la tua serata. | La tua location. Una serata su misura. | The current line says the venue is tailored; the evening is |
| Una serata su commissione per il tuo pubblico | Una serata creata per il tuo pubblico | "Su commissione" may suggest a percentage commission |
| Contattaci come location | Parlaci della tua location | More natural, and already used in the form |

Questions for the native speaker: does *tu* feel right for a hotel manager who has just received an email written with *voi*? Should *diritti musicali* name SIAE?
