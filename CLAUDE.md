# Digital Trust Platform · Postel — istruzioni per Claude

Prototipo navigabile in italiano della Digital Trust Platform (DTP) dell'ipotetica compagnia Postel:
vetrina pubblica, attivazione, portale cliente, developer portal e console operativa Postel.
Tutti i dati mostrati sono di esempio; nessuna integrazione è reale.

Per avvio, comandi, stack e note tecniche dettagliate vedi anche `README.md` e `replit.md`
(quest'ultimo è il file di istruzioni dell'assistente di Replit: va tenuto allineato con questo).

## Regole di lavoro

- Lavora sempre e soltanto sulla versione attuale del progetto. Confronti con versioni precedenti solo se richiesti.
- Questo repository è la fonte di verità del mockup, anche per la grafica. Le modifiche arrivano da Claude Code
  e da Replit, che si sincronizza su GitHub; prima di intervenire recupera l'ultima versione del ramo `main`.
- Interfaccia, testi e documentazione in italiano, con registro professionale.
- I segnaposto come `[DA DEFINIRE]`, `[IBAN POSTEL]` o `[TESTO DA FORNIRE E APPROVARE A CURA DI POSTEL]`
  indicano decisioni ancora aperte: non sostituirli con valori inventati. Fanno eccezione i giorni che l'analisi
  ha fissato come «valore d'esempio» (60 giorni per pagare la prima fattura, solleciti a 7, 15 e 30 giorni, sospensione
  a 45 giorni, conservazione dei dati per 90 giorni): vanno mostrati
  sempre con la dicitura «valore d'esempio».
- Mantieni ben visibile la dicitura "Prototipo dimostrativo" e non presentare mai il login come un sistema di sicurezza.

## Flusso di lavoro

L'analisi funzionale si svolge in una sessione separata di Claude, che cura i tre documenti di analisi.
Questa sessione di Claude Code implementa sul repository.

| Attività | Chi la svolge |
|---|---|
| Analisi e cambi dei requisiti | Sessione di analisi: aggiorna i documenti e prepara le istruzioni per Claude Code |
| Grafica: design di nuove pagine, rielaborazioni grafiche, immagini e illustrazioni | Sessione di analisi, con una propria pull request o un ramo di design |
| Implementazione di requisiti e integrazione della grafica fornita | Claude Code, seguendo le istruzioni ricevute |

- La fonte grafica è solo il sito in questo repository: non esistono altre copie del mockup da tenere allineate.
- Non cambiare di tua iniziativa flussi, ruoli, permessi, regole di business o contenuti funzionali: se una richiesta
  li tocca senza istruzioni dalla sessione di analisi, segnalalo prima di procedere.
- Le rielaborazioni grafiche non devono alterare comportamento e contenuti funzionali delle pagine.
- Non creare né ridisegnare immagini, illustrazioni o layout di tua iniziativa: integra la grafica fornita dalla sessione
  di analisi senza modificarla. Se una issue richiede grafica non ancora fornita, chiedila con un commento sulla issue.
- A fine lavoro riepiloga schermate e file modificati, così la sessione di analisi può verificare l'allineamento
  con i documenti.

### Comunicazione tramite GitHub

Le due sessioni non si parlano direttamente: il canale è questo repository.

- **Dall'analisi a Claude Code: issue con etichetta `analisi`.** Quando l'utente scrive "Lavora sulla issue #N",
  leggi la issue (`gh issue view N --comments`) e segui scopo, modifiche per schermata, regole da preservare,
  fuori ambito e criteri di accettazione. Non andare oltre quanto indicato.
- **Dubbi:** se la issue è ambigua o in conflitto con il codice o con queste istruzioni, scrivi un commento sulla
  issue e fermati su quel punto; la risposta arriva nello stesso posto.
- **Da Claude Code all'analisi: pull request.** Ogni modifica al codice, anche solo grafica, va in un ramo dedicato
  e in una pull request verso `main` che compila il modello `.github/pull_request_template.md`.
  Se nasce da una issue, scrivi `Closes #N` nella sezione "Issue collegata".
- **Etichetta `allineato`:** la aggiunge la sessione di analisi dopo aver recepito la pull request nei documenti.
  Non aggiungerla e non toglierla.

## Struttura

- `artifacts/dtp-portal` — applicazione React/Vite.
  - `src/App.tsx`: la radice `/` apre la vetrina V-01, pagina iniziale del sito.
  - `src/pages/login.tsx`: accesso demo su `/accesso`.
  - `src/pages/workspace.tsx`: indice delle schermate su `/workspace`, richiede una sessione demo.
  - `public/mockups/`: le 22 schermate come pagine HTML indipendenti, più i moduli condivisi
    (`dtp-auth.js`, `dtp-catalogo.js`, `dtp-contract-pdf.js`, `dtp-modifiche.js`, `dtp-subentro.js`, `dtp-deleghe.js`, `dtp-pagamenti.js`, `dtp-tour.js`, `dtp-theme.css`, `dtp-acquisto.css`,
    `dtp-vetrina.css` e `dtp-vetrina.js` per testata, banner, card e modulo di contatto dell'area pubblica).
    Le immagini sono in `img/`: `dtp-hero.svg` (banner), `dtp-accesso.svg` (pagina di accesso), `servizi/<id>.svg` (una per ciascuna delle 7 capability) e `pacchetti/<id>.svg` (una per ciascuno dei 6 pacchetti preconfigurati), copiate da `design/img/`.
    `dtp-postel-ext.css` dà l'aspetto ai sistemi esterni di Postel simulati (accesso e registrazione V-06, pagamento V-07)
    e `dtp-postel-ext.js` ne gestisce il comportamento: l'account simulato va in `sessionStorage` `dtp-demo-account`
    senza password, il pagamento si registra nella bozza di V-02.
    V-02 conserva la bozza del percorso (carrello, codici, dati, stato dei passi, riferimento della richiesta, mai la password)
    in `sessionStorage` `dtp-demo-v02-bozza`, così sopravvive al passaggio da V-06 e V-07; i codici sconto del commerciale
    sono in `localStorage` `dtp-demo-discount-codes`, separati dai codici di configurazione (solo servizi e quantità).
    `design/` contiene le schermate di riferimento grafico fornite dalla sessione di analisi (indice in `design/index.html`):
    non fanno parte della navigazione e non vanno modificate; si integrano nelle pagine indicate dalle issue.
    `dtp-modifiche.js` tiene le richieste di modifica dell'offerta del cliente di esempio (avvio, approvazione del
    legale rappresentante, firma, verifica automatica della firma) in `localStorage` `dtp-demo-modifiche`, condivise da H, M5, U, N, O2 e O5.
    Nello stesso archivio stanno il rinnovo e il recesso di M5 (`kind` `rinnovo` e `recesso`): finestre «Rinnova il contratto»
    (stesse condizioni o cambio dell'offerta con prezzo ricalcolato) e «Recesso dal contratto» (preavviso `[DA DEFINIRE]`, data di
    efficacia, obblighi residui ed effetti d'esempio), poteri di rappresentanza verificati e firma simulata del legale rappresentante,
    esiti «Rinnovo confermato» e «Recesso registrato» in M5, N e O2 (pratica «Recesso · conguaglio da emettere»); il delegato
    amministrativo li invia per approvazione e li firma il legale rappresentante. In M5 il selettore dimostrativo
    «Contratto in corso / Recesso registrato / Cessato» mostra anche il contratto cessato.
    Sempre in `dtp-demo-modifiche` stanno gli atti di modifica predisposti dal commerciale in O5 («Prepara atto di modifica»:
    servizi e quantità dall'offerta attiva, prezzo ricalcolato, sconto entro la soglia del sistema, «Invia al cliente»), con
    origine «Commerciale» e validazione automatica simulata «Atto validato»: in H «Da decidere», M5 e N il cliente li vede come
    «Modifica dell'offerta proposta dal commerciale»; il legale rappresentante approva e firma, il delegato amministrativo invia
    per approvazione e firma dopo l'approvazione, entrambi possono rifiutare con motivo facoltativo; O2 ne mostra stato ed esito.
    `dtp-subentro.js` tiene il cambio del legale rappresentante del cliente di esempio (invito da U-02, richiesta in V-03,
    esiti e approvazione in O2-07) in `localStorage` `dtp-demo-subentro`.
    `dtp-deleghe.js` tiene i delegati del cliente di esempio, più di uno per tipo (nomine, inviti in attesa, reinvio e annullamento
    da U-02, atto firmato dal legale rappresentante quando nomina, accettazione dimostrativa con notifica «Delega attivata» in N,
    destinatari degli avvisi in M1-07) in `localStorage` `dtp-demo-deleghe`. Nello stesso archivio stanno revoca e sostituzione dei
    delegati da U-02, riservate al legale rappresentante: data di efficacia (oggi per default, mai passata), impatti (funzioni, avvisi
    di M1-07, richieste in corso), atto firmato da lui con firma simulata e verificata; con data futura «Revoca programmata» o
    «Sostituzione programmata» e il pulsante dimostrativo «Simula la data di efficacia»; alla data l'uscente va in «Delegati revocati»
    e i suoi avvisi passano al legale rappresentante, o al subentrante dopo l'accettazione; notifiche in N e voci nel registro di U.
    `dtp-pagamenti.js` tiene i pagamenti del cliente di esempio: stato dimostrativo (In regola, In scadenza, Scaduto,
    con solleciti inviati e sospensione a 45 giorni come valori d'esempio) in `sessionStorage` `dtp-demo-stato-pagamenti`, condiviso da H-02, M4, N, O2-08 e O5-05, e il «Paga ora» di una
    fattura del portale in `sessionStorage` `dtp-demo-pagamento-fattura`, completato dal pagamento simulato V-07 (`?fattura=`).
    Gli avvisi `.notice`, il blocco `.iban` e le pastiglie `.sol` del design sono anche in `dtp-theme.css`.
    `dtp-tour.js` gestisce la visita guidata della homepage H per il legale rappresentante (cinque passi, `design/H-visita-guidata.html`):
    parte alla prima apertura di H, si salta o si conclude salvando `localStorage` `dtp-demo-lr-tour`, si riapre con
    «Rivedi la visita guidata» nel banner blu di H, sulla riga del saluto; nell'accesso demo «Ripristina la visita guidata» la azzera.
    Il pulsante "Ripristina dati demo" del login azzera queste richieste, il subentro, i delegati nominati, i codici di configurazione (`dtp-demo-config-codes`)
    e sconto, la bozza di V-02, l'account simulato, lo stato dimostrativo dei pagamenti, il pagamento di una fattura e la visita guidata
    e toglie la chiave `dtp-demo-lr-setup` del primo setup eliminato, se rimasta nel browser.
  - `tests/`: test node su accesso demo, PDF del contratto, modifiche dell'offerta, rinnovo, subentro del legale rappresentante,
    delegati per tipo in U-02 e M1-07, scheda del servizio V-04, card di V-01, percorso di V-02 (codice sconto, accesso simulato,
    verifiche, scelta del pagamento), «Seleziona tutto» di V-02, canone mensile, pagamento delle fatture, solleciti e sospensione,
    soglie di M1-07 riferite alla quantità stimata, importo a consumo del cliente di esempio, stati rispetto alla stima, visita guidata della homepage, catalogo a consumo di capability e pacchetti preconfigurati (fee e canone per quantità stimata, scaglioni del consumo, sconto pacchetto su fee e canone, riconoscimento del pacchetto, pulsanti dei pacchetti, finestra «i» e riepilogo «Il tuo ordine» di V-02, card di V-01, tabelle di V-04, PDF del contratto), rinnovo con due opzioni e recesso guidato di M5, atto di modifica predisposto dal commerciale,
    revoca e sostituzione dei delegati con data di efficacia, allineamenti trasversali (formato valuta di `DTP.eur` e `DTP.eurK` su file, pagine e PDF, costi interni di O4 ogni 1.000 unità,
    spazio non separabile prima di «€», nessun overage, quantità inclusa, componente variabile o esaurimento nel portale e nella console, nessuna famiglia visibile, «capability» per le voci dell'offerta, banner di V-01, nomi delle capability nel portale e nella console, sei capability nelle viste per capability della console senza «Invio SdI»,
    account MyPoste Business, codici senza «BOZZA», nessun testo sulla controfirma).
- `artifacts/api-server`, `lib/db` — scaffolding non usato dalla demo.
- `artifacts/mockup-sandbox` — ambiente di progettazione di Replit.
- `.github/workflows/pages.yml` — pubblicazione su GitHub Pages.

## Schermate

| Gruppo | Codici | File |
|---|---|---|
| Vetrina (pubblica) | V-01 vetrina (pagina iniziale), V-02 attivazione, V-03 subentro del legale rappresentante, V-04 scheda del servizio, V-05 contatta un consulente | `vetrina-V01-catalogo.html`, `vetrina-V02-contratto.html`, `vetrina-V03-subentro.html`, `vetrina-V04-servizio.html`, `vetrina-V05-consulente.html` |
| Sistemi esterni di Postel simulati (pubblici) | V-06 accesso e registrazione, V-07 pagamento, raggiunti da V-02 | `vetrina-V06-accesso-postel.html`, `vetrina-V07-pagamento-postel.html` |
| Cliente | H, U, M1–M5, A, N | `cliente-*.html` |
| Tecnico | D0 developer portal | `tecnico-D0-developer-portal.html` |
| Console Postel | O1–O5 | `postel-O*.html` |

I nomi dei file non vanno cambiati: le pagine si collegano tra loro con questi nomi e `dtp-auth.js` li usa per i permessi.

## Accesso demo e ruoli

`public/mockups/dtp-auth.js` è l'unica fonte per utenze, permessi per pagina (`PAGES`), destinazioni e controlli.
È usato dalle pagine HTML, dall'app React (tramite `src/lib/demo-auth.ts`) e dai test.

| Utente / password | Ruolo | Destinazione |
|---|---|---|
| LR / LR1 | Legale rappresentante | H (accede anche alle aree degli altri ruoli del cliente, D0 compreso) |
| DA / DA1 | Delegato amministrativo | H |
| DO / DO1 | Delegato operativo | H |
| DT / DT1 | Delegato tecnico | D0 |
| C / C1 | Commerciale | O1 |
| O / O1 | Operations | O3 |
| CDG / CDG1 | Controllo di gestione | O4 |

- Il ruolo arriva dalla sessione demo, non da un selettore in pagina.
- Chi non può aprire una pagina viene reindirizzato alla propria area; gli anonimi vanno al login.
- I ruoli Postel non aprono il portale cliente.
- Se cambi i ruoli ammessi in una pagina, aggiorna `PAGES` in `dtp-auth.js`: il test `demo-auth.test.mjs` fallisce se non coincidono.

## Regole di prodotto da preservare

Sono le regole decise dall'analisi. Dove il sito non è ancora allineato, l'allineamento avviene tramite le
issue con etichetta `analisi` aperte: in caso di dubbio prevale la issue.

- Offerta componibile, con pagamento a consumo: non esistono bundle a prezzo fisso (Base, Medium, Pro, Enterprise) né
  ricariche. Il cliente sceglie capability e quantità stimate; il prezzo è calcolato dalla piattaforma come fee di attivazione
  e canone mensile, riferiti al tenant e non ai servizi, e il consumo effettivo si paga a parte per scaglioni. Ogni variazione
  è un upgrade o una modifica dell'offerta e del contratto. Base, Medium, Pro e Integrator sono solo tipologie con cui Postel
  raggrupperà i clienti, non pacchetti. Il catalogo ha 6 capability acquistabili (`ident` Identificazione digitale, `doc`
  Document Composition, `firma` Firma elettronica avanzata (FEA), `sigmar` Sigillo e marca temporale, `cons` Conservazione,
  `not` Business Communication) più `wallet` «Prossimamente»; i vecchi codici `sigillo` e `marca` si leggono come `sigmar`,
  le altre capability uscite dal catalogo si ignorano. Ogni capability ha fee e canone base alla quantità minima, che crescono
  con la quantità stimata come base × √(quantità ÷ minima), arrotondati al centesimo, e prezzi a consumo per scaglioni.
  I pacchetti preconfigurati sono combinazioni di capability senza opzionali (`onboarding`, `firma`, `comunicazioni`,
  `fatturazione` acquistabili; `gruppo` e `wallet` «Prossimamente»). Si possono attivare più pacchetti insieme: è attivo un
  pacchetto scelto dall'utente finché tutte le sue capability restano selezionate, oppure riconosciuto in automatico quando
  tutte le sue capability sono selezionate, salvo che sia contenuto in un altro pacchetto attivo. Solo i pacchetti attivi hanno
  `aria-pressed="true"` e la spunta ✓. Lo sconto pacchetto del 10% si applica una sola volta su fee e canone di ogni capability
  che appartiene ad almeno un pacchetto attivo, prima del codice sconto del commerciale; togliere un pacchetto attivo toglie la
  spunta solo alle capability che non sono in un altro pacchetto attivo.
  Il primo pagamento è fee netta più primo canone netto. Sconto pacchetto, formula di crescita e prezzi a consumo sono valori
  d'esempio (dipendenze tra capability `[DA DEFINIRE]`, per ora nessuna). Il campo famiglia non compare nell'interfaccia.
  I prodotti «Prossimamente» non si acquistano. Portale cliente e console usano lo stesso modello (issue #75): niente overage,
  quantità incluse, componente variabile o esaurimento. La quantità stimata non è un limite: si paga il consumo effettivo per
  scaglioni (`DTP.perScaglione`, `DTP.scaglioneLabel`, per esempio «Scaglione 2 · 0,25 € per firma») più il canone, e superare
  la stima non ha effetti economici. Le soglie sono informative e riferite alla stima: Regolare, Attenzione (70%), Critico (90%),
  Oltre la stima (dal 100%) e «Superamento anticipato» se la data prevista cade prima del rinnovo (`DTP.statoSoglia`, soglie
  modificabili in M1-07). «Aggiorna la stima» è facoltativo ed è una modifica dell'offerta che ricalcola il canone (fee non
  dovuta). Il cliente di esempio (`DTP.esempio`) ha `doc` 10.000, `firma` 20.000, `not` 50.000 e `cons` 25.000, senza pacchetti:
  FEA oltre la stima (21.120 firme, 5.780,00 € a consumo), Document Composition critica, Business Communication in attenzione,
  Conservazione regolare; fatture mensili di canone e consumi (periodicità di fatturazione dei consumi `[DA DEFINIRE]`) e
  aggiornamento della stima di FEA da 20.000 a 25.000 in attivazione. Delegato operativo e delegato tecnico non vedono importi.
  L'assistenza (PIX) è un servizio della piattaforma per tutti i clienti e non si vende: restano la pagina Assistenza (A) e
  PIX come sistema di ticketing della console.
- Importi: ogni importo in euro si scrive nel formato valuta standard, con separatore delle migliaia, due decimali e
  simbolo dopo l'importo (`1.234,56 €`, `930,00 €`, `0,50 €`; negativi `−93,00 €`), con lo spazio non separabile (U+00A0)
  tra importo e simbolo, così «€», «k€» e «M€» non vanno mai a capo da soli, in tutte le pagine, nel PDF del
  contratto, nelle e-mail simulate e nelle notifiche. Il formattatore unico è `DTP.eur` (`DTP.eur2` ne è un alias);
  nessuna pagina costruisce importi a mano. Solo negli indicatori e nei grafici della console gli importi si abbreviano
  con `DTP.eurK`: due decimali e `k€` o `M€` (da 1.000 k€ in su si passa a `M€`, per esempio `38,00 k€`, `3,42 M€`).
  I costi unitari interni di O4 si esprimono ogni 1.000 unità (per esempio `16,50 € ogni 1.000 documenti`).
  Percentuali, quantità e date non cambiano. Il campo famiglia non compare nell'interfaccia (restano solo le famiglie
  API di D0) e le voci dell'offerta si chiamano «capability»; «servizio» resta per il processo del cliente o l'accesso
  alla piattaforma (per esempio «servizio disabilitato per mancato rinnovo»).
  Le viste per capability della console (O1 clienti e ARR, matrice di saturazione, O3 livelli di servizio, O4 marginalità e
  costi unitari) usano le sei capability del catalogo (issue #78). «Invio SdI» non è una capability: resta solo come API nel
  D0 e tra gli esiti di processo di M3; in O3 l'incidente sugli esiti SDI indica «Sistema di Interscambio (esterno)», in O4 il
  fornitore Canale SDI indica «Passaggio interno · invio SdI».
- Un'azienda può avere più tenant, cioè più configurazioni tecnico-commerciali distinte; il primo tenant è abilitato
  dopo il pagamento della prima fattura. Creazione dei tenant aggiuntivi e scelta del tenant nel portale sono `[DA DEFINIRE]`.
- V-01 è la pagina iniziale del sito, in sola consultazione e senza carrello: testata con le aree di offerta, banner
  con le azioni «Acquista» (verso V-02) e «Contatta un consulente» (verso V-05); due sezioni, «Pacchetti preconfigurati» e
  poi «Capability», con la sola ricerca (nessun filtro per famiglia). La card del pacchetto mostra immagine, capability
  incluse, canone e fee di listino barrati e scontati con lo sconto pacchetto; la card della capability immagine, breve
  descrizione, prezzo a consumo «da» (primo scaglione), canone e fee alla quantità minima e i pacchetti che la includono;
  i prodotti «Prossimamente» hanno una card dedicata senza acquisto. Ogni card apre la scheda V-04, da cui «Acquista» apre
  V-02 con la capability alla quantità minima o con il pacchetto già selezionato.
- V-04 (`?servizio=<id>` per una capability, `?pacchetto=<id>` per un pacchetto, `?funnel=<id>` come alias): presentazione
  con prezzo e azioni, caratteristiche e passi di acquisto, offerta e prezzi (per la capability scaglioni del consumo e fee e
  canone per quantità stimata, per il pacchetto tabella con fee e canone di listino, sconto pacchetto e prezzo scontato),
  video, domande frequenti, documentazione e prodotti correlati; i prodotti «Prossimamente» non hanno «Acquista»;
  un identificativo sconosciuto mostra «Servizio non trovato».
- Le pagine pubbliche (V-01 … V-05) condividono la testata a due livelli: segmenti di clientela con
  «Contatta un consulente» e barra di sessione, marchio Postel e menu delle aree di offerta. L'accesso demo è su `/accesso`.
- V-05 raccoglie la richiesta di contatto con controlli formali e conferma; nel prototipo nulla viene inviato o salvato.
- V-02 segue l'ordine: configurazione con i pulsanti dei pacchetti preconfigurati (selezionano o tolgono le loro
  capability, stato in `aria-pressed`) e un unico elenco di capability con casella di selezione, finestra «i» con gli
  scaglioni del consumo, quantità stimata con i pulsanti − e + e contributo a fee e canone; riepilogo «Il tuo ordine» con
  le capability scelte, i pacchetti attivi, fee e canone di listino, sconto pacchetto, codice sconto, fee e canone
  netti e primo pagamento (fee e primo canone, IVA esclusa); il comando «Seleziona tutto» (ogni capability acquistabile
  almeno alla quantità minima, le quantità più alte restano), "Genera codice di configurazione", campo per inserire
  un codice esistente e campo per il codice sconto del commerciale; accesso o registrazione con le credenziali del
  sistema di accesso di Postel (account MyPoste Business, esterno e simulato, senza SPID né CIE), con i dati riportati nel modulo; dati di azienda
  e legale rappresentante con controlli formali all'inserimento e verifica di codice fiscale e partita IVA, compresa la
  loro corrispondenza, prima di generare il contratto; contratto con le sole capability configurate, quantità stimate, scaglioni del consumo, pacchetti attivi, fee, canone e sconti, firmato con la firma
  digitale del legale rappresentante fuori dalla pagina e caricato come allegato; verifica automatica della firma e
  della visura camerale (per chi non è iscritto al Registro delle imprese, corrispondenza tra codice fiscale del titolare
  e partita IVA); riepilogo con la prima fattura e la scelta tra «Paga ora» (sistema di pagamento di Postel, esterno e
  simulato) e «Paga dopo» (IBAN e causale del bonifico); prima e-mail con l'esito e la prima fattura; seconda e-mail con
  conferma del pagamento, contratto e attivazione dell'area clienti con i servizi (tenant abilitato e accesso con le
  credenziali dell'account solo dopo il pagamento); primo accesso. Senza pagamento entro 60 giorni (valore d'esempio) la
  richiesta decade. La durata del contratto decorre dall'attivazione.
- Postel non controfirma nessun atto (primo contratto, modifiche dell'offerta, rinnovi): le verifiche sono automatiche
  e non serve un'azione del commerciale. In O2-07 il commerciale vede origine, stato ed esito delle verifiche; resta
  solo l'approvazione del subentro del legale rappresentante.
- Il primo acquisto è concluso solo dal legale rappresentante. Il commerciale può preparare in V-02, in modalità
  assistita, solo la configurazione di capability e quantità con uno sconto entro una soglia controllata dal sistema,
  e genera per il legale rappresentante il codice di configurazione, che contiene solo capability e quantità, e il codice
  sconto, da inserire nel campo dedicato dell'acquisto. Lo sconto decade se il legale rappresentante modifica la
  configurazione, anche aggiungendo o togliendo un pacchetto. Il commerciale non inserisce dati, non carica il
  contratto e non invia la richiesta.
- Modifiche dell'offerta: il delegato amministrativo avvia, il legale rappresentante approva (evidenza conservata),
  il delegato firma l'atto, la piattaforma verifica la firma in automatico e la modifica è attiva. Il legale
  rappresentante può avviare e firmare direttamente.
- La variazione del referente amministrativo per la fatturazione è riservata al legale rappresentante, che la avvia
  e la firma; il delegato amministrativo non può avviarla né firmarla.
- Deleghe gerarchiche (U): il legale rappresentante nomina e modifica i poteri di tutti i delegati, il delegato
  amministrativo dei soli delegati operativo e tecnico, il delegato operativo del solo delegato tecnico. Sostituzione
  e revoca restano al legale rappresentante, con data di efficacia (oggi o futura) e atto firmato da lui; alla data
  di efficacia funzioni e avvisi dell'uscente passano al legale rappresentante o al subentrante che ha accettato. Quando nomina o modifica i poteri il legale rappresentante, firma lui l'atto
  generato dalla piattaforma (firma simulata e verificata in automatico); quando nomina un delegato il firmatario è `[DA DEFINIRE]`.
  La delega si attiva quando il delegato accetta l'atto e il legale rappresentante ne riceve notifica in N.
- Il rinnovo non è tacito ed è manuale, con avvisi e solleciti di scadenza: alla scadenza senza rinnovo il servizio è
  disabilitato e i dati sono conservati per 90 giorni (valore d'esempio), poi cancellati. Si rinnova alle stesse condizioni o
  cambiando offerta; recesso con preavviso `[DA DEFINIRE]`, data di efficacia, obblighi residui e comunicazione firmata.
  Rinnovo e recesso li avvia e li firma il legale rappresentante, dopo la verifica simulata dei poteri di rappresentanza;
  il delegato amministrativo li invia per approvazione.
- Pagamenti: nessun addebito automatico; ogni fattura si paga con «Paga ora» o con bonifico; l'approvazione della fattura
  è una presa visione che non blocca il pagamento. Gli stati di pagamento sono tre: In regola, In scadenza, Scaduto.
  A fattura scaduta la DTP invia al cliente solleciti a 7, 15 e 30 giorni e ne informa commerciale e controllo di gestione;
  a 45 giorni il tenant è sospeso fino al pagamento (valori d'esempio).
- Cambio del legale rappresentante: percorso pubblico V-03, avviato da U-02 (legale rappresentante o delegato
  amministrativo) o dall'area pubblica; l'utenza precedente è revocata solo dopo verifica della firma digitale,
  visura camerale e approvazione di Postel.
- Nessun primo setup: al primo accesso, dopo l'attivazione, il legale rappresentante entra direttamente nella homepage H.
  Il legale rappresentante, unico, ricopre sempre tutte le deleghe (amministrativa, operativa e tecnica) e accede alle
  aree di tutti gli altri ruoli del cliente, developer portal compreso. I delegati si nominano solo da U, secondo le
  deleghe gerarchiche, anche più di uno per tipo di delega. Le soglie si modificano solo in M1-07.
- Stile ispirato a Poste Italiane su tutte le pagine: testata gialla, blu `#0047BB`, sfondi chiari, font Inter,
  mantenendo l'identità Postel.

## Comandi

```sh
pnpm install --frozen-lockfile
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/dtp-portal dev
pnpm --filter @workspace/dtp-portal typecheck
pnpm --filter @workspace/dtp-portal test
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/dtp-portal build
```

`PORT` e `BASE_PATH` sono obbligatori: senza, Vite si ferma con un errore.

## Pubblicazione su GitHub Pages

Il sito è pubblicato su `https://thedoublegear.github.io/digital-trust-platform/`.
Ogni push su `main` avvia `.github/workflows/pages.yml`, che compila il portale e lo pubblica.

Per non rompere il sito pubblicato:

- Il sito vive nella sottocartella `/digital-trust-platform/`. Nelle pagine di `public/mockups/` usa solo
  collegamenti relativi (`cliente-H-catalogo.html`, `../workspace`), mai percorsi che iniziano con `/`.
- Se il repository viene rinominato, aggiorna `BASE_PATH` in `pages.yml`.
- Non togliere la copia di `index.html` in `404.html`: serve perché `/workspace` funzioni quando viene ricaricata.
- Le librerie usate dalle pagine vanno servite localmente (come `vendor/jspdf.umd.min.js`, preparato da
  `scripts/prepare-pdf.mjs`), non da CDN.

## Documentazione di analisi collegata

Il mockup è accompagnato da tre documenti di analisi: Personas, Legale rappresentante e Requisiti.
Quando cambiano flussi, ruoli, permessi o schermate, segnala quali documenti vanno aggiornati.
Nei documenti non si citano esempi o dati presi dal mockup.
