# 💶 Gruzzolo 2.0: gestione delle finanze personali, con account

Web app installabile (PWA) per telefono e PC, con APK Android generato in automatico.
Gestisce entrate, uscite, budget, abbonamenti, investimenti e patrimonio, con grafici, categorie automatiche e analisi della spesa.
Tutto gratuito: hosting su **GitHub Pages**, account personali (Google o email) su **Firebase** con dati **cifrati end-to-end** e APK compilato da **GitHub Actions**.

```
 Telefono (PWA o APK) ──┐                           ┌── PC (PWA in Chrome/Edge)
                        ├─► Firestore: users/{uid} ◄─┤
   cifra con il PIN ────┘   (solo testo cifrato,     └─── decifra con lo stesso PIN
   dell'utente               ognuno vede solo il suo)
```

## Funzioni
- **Movimenti**: uscite, entrate e trasferimenti tra conti; ricerca e filtri; import dell’estratto conto **CSV/Excel** con riconoscimento dei duplicati.
- **Categorie automatiche**: parole chiave già pronte per i negozi e servizi più comuni in Italia (Esselunga, ATM, A2A, Netflix…). L’app **impara dalle tue correzioni**.
- **Budget mensili** per categoria, con avvisi all’80% e al 100% e proiezione a fine mese. Il pulsante “Suggerisci dalla media” li imposta in un clic.
- **Abbonamenti**: costo mensile, annuale e su 5 anni; date di rinnovo; registrazione automatica della spesa a ogni rinnovo; **rilevamento automatico** degli abbonamenti dai movimenti.
- **Investimenti**: posizioni, prezzo medio e attuale, guadagno o perdita, allocazione.
- **Patrimonio**: conti, beni e debiti, patrimonio netto e andamento nel tempo.
- **Analisi**: motore locale gratuito e offline (categorie sopra la media, budget sforati, regola 50/30/20, piccole spese ricorrenti, spese anomale, risparmio potenziale) + **AI facoltativa** (Gemini gratuito, Groq, OpenRouter o Ollama). All’AI vengono inviati solo dati aggregati.
- Funziona **offline**, tema chiaro e scuro, backup ed export in JSON e CSV.

---

## 1) Pubblicare l’app su GitHub Pages (5 minuti)
1. Crea un repository **pubblico**, ad esempio `gruzzolo-2.0`, e carica **il contenuto** di questa cartella (anche le cartelle nascoste `.github` e `.nojekyll`).
   - Da browser: *Add file → Upload files* e trascina tutto.
   - Da terminale: `git init && git add . && git commit -m "Gruzzolo" && git branch -M main && git remote add origin https://github.com/TUOUTENTE/gruzzolo-2.0.git && git push -u origin main`
2. Apri *Settings → Pages*, alla voce *Source* scegli **Deploy from a branch**, poi `main` e `/ (root)`, e premi **Save**.
3. Dopo circa un minuto l’app è online su `https://TUOUTENTE.github.io/gruzzolo-2.0/`.

> Nel repository pubblico c’è **solo il codice**. I tuoi dati non vengono mai salvati lì.

## 2) Installarla
- **PC (Windows, Mac o Linux)**: apri l’indirizzo con Chrome o Edge e premi l’icona “Installa” nella barra degli indirizzi. L’app si apre in una finestra sua, con l’icona nel menu Start o nel Dock, come un normale programma. Un `.exe` non serve.
- **Android**: apri l’indirizzo con Chrome, poi *menu ⋮ → Installa app*. Chrome crea una vera app installata, che si **aggiorna da sola** a ogni modifica del codice.
- **iPhone**: Safari → *Condividi → Aggiungi alla schermata Home*.

## 3) APK Android (facoltativo)
Il workflow `.github/workflows/android-apk.yml` compila l’APK gratis:
1. Sul repository apri la tab **Actions**, poi **Build APK Android** e premi **Run workflow**.
2. Dopo circa 5 minuti scarica `Gruzzolo-2.0-APK` dagli *Artifacts* della build. Se invece crei un tag `v1.0.0`, l’APK compare anche nelle **Releases**.
3. Sul telefono apri il file `.apk` e consenti l’installazione da “origini sconosciute”.

L’APK contiene una copia del codice: per aggiornarlo va ricompilato. Per questo, sul telefono è più comoda la PWA installata da Chrome. Le due versioni sono comunque interscambiabili, perché si sincronizzano allo stesso modo.

## 4) Account e sincronizzazione (Firebase, gratuito)
Ogni persona crea il proprio account con **Google** o con **email e password**. I dati di ciascun account restano separati e vengono **cifrati sul dispositivo** con un PIN personale (AES-256-GCM, chiave derivata con PBKDF2-SHA256 a 310.000 iterazioni) prima di arrivare su Firestore. Chi amministra il progetto vede solo testo cifrato.

Configurazione, da fare una volta:
1. Su <https://console.firebase.google.com> crea un progetto (Google Analytics non serve).
2. *Build → Authentication → Get started*. Abilita **Google** ed **Email/Password**. In *Settings → Authorized domains* aggiungi `TUOUTENTE.github.io`.
3. *Build → Firestore Database → Create database*: scegli una località in Europa (es. `eur3`) e la modalità **production**. Nella scheda *Rules* incolla il contenuto di `firestore.rules` e pubblica.
4. *Impostazioni progetto → Le tue app → Web (</>)*: registra l’app e copia `apiKey`, `authDomain`, `projectId` e `appId` in `js/firebase-config.js`. Non sono dati segreti.

Note:
- Il piano gratuito Spark basta ampiamente: 50.000 letture e 20.000 scritture al giorno, 1 GB di spazio.
- Sincronizzazione in tempo reale: una spesa aggiunta dal telefono compare sul PC in pochi secondi.
- **PIN dimenticato**: i dati nel cloud non sono recuperabili da nessuno. Si può solo ricominciare da zero.
- All’uscita dall’account, la copia locale viene cancellata dal dispositivo.
- Nell’**APK** l’accesso con Google non è disponibile, perché Google blocca il login nelle WebView. Per questo chi entra con Google deve creare subito una password: nell’APK userà la sua email Google e quella password, ritrovando lo stesso account e gli stessi dati.

## 5) Analisi AI (facoltativa e gratuita)
- **Google Gemini**: su <https://aistudio.google.com> premi *Get API key*. Nell’app vai in *Impostazioni → Analisi AI*, scegli “Google Gemini” e indica il modello `gemini-2.5-flash` (o quello più recente disponibile).
- **Groq** o **OpenRouter**: scegli “Compatibile OpenAI”, poi inserisci URL base, chiave e modello.
- **Ollama in locale**: URL `http://localhost:11434/v1`, nessuna chiave. Funziona dal PC dove gira Ollama.

Senza AI, l’analisi locale funziona comunque e non costa nulla.

## Importare l’estratto conto
*Movimenti → Importa*. Accetta CSV ed Excel (.xlsx/.xls) esportati dall’home banking. Riga di intestazione e colonne vengono riconosciute da sole, ma puoi correggerle. Formati supportati: un’unica colonna di importi con segno +/− oppure colonne Entrate e Uscite separate. Il file viene letto solo nel browser.

## Sviluppo
Non serve nessuna build: è HTML, CSS e JavaScript (moduli ES).
```
npm run serve     # http://localhost:8080
```
Struttura: `js/store.js` (dati, merge, calcoli) · `js/cloud.js` (account, archivio cifrato, sync) · `js/auth-ui.js` (schermate di accesso) · `js/crypto.js` · `js/categorize.js` · `js/insights.js` (analisi e AI) · `js/views.js` (pagine) · `js/forms.js` (moduli e import).
Prima di pubblicare un aggiornamento, cambia `VERSION` in `sw.js`, così le app installate scaricano i file nuovi.
