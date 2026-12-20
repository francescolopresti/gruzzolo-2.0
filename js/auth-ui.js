// Schermate di accesso, registrazione e PIN di cifratura
import { esc, toast } from './util.js';
import * as cloud from './cloud.js';

const root = () => document.getElementById('auth');
function show(html) {
  const r = root();
  r.innerHTML = `<div class="auth-card"><div class="auth-brand"><img src="icons/favicon.svg" alt="" width="44" height="44"><div><b>Gruzzolo <small class="v2">2.0</small></b><span>Le tue finanze, in ordine</span></div></div>${html}</div>`;
  r.hidden = false;
  document.body.classList.add('locked');
  return r;
}
export function hideAuth() { root().hidden = true; root().innerHTML = ''; document.body.classList.remove('locked'); }

const busy = (btn, on, label) => { btn.disabled = on; if (on) { btn.dataset.l = btn.innerHTML; btn.innerHTML = `<span class="spinner"></span> ${label || ''}`; } else if (btn.dataset.l) btn.innerHTML = btn.dataset.l; };
const err = (r, msg) => { const e = r.querySelector('.auth-err'); e.textContent = msg || ''; e.hidden = !msg; };

// ---------- Accesso / registrazione ----------
export function showLogin(mode = 'login') {
  const reg = mode === 'register';
  const g = cloud.googleAvailable();
  const r = show(`
    <h1>${reg ? 'Crea il tuo account' : 'Accedi'}</h1>
    <p class="muted">${reg ? 'Ogni account ha i propri dati, separati e cifrati.' : 'Ritrova i tuoi dati su tutti i tuoi dispositivi.'}</p>
    ${g ? `<button class="btn google" id="gBtn" type="button"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Continua con Google</button>
    <div class="auth-or"><span>oppure con email</span></div>` : `<div class="notice small">Nell’app Android l’accesso con Google non è disponibile. <b>Ti sei registrato con Google?</b> Entra con la tua email Google e la password che hai creato al primo accesso.</div>`}
    <form id="aForm" novalidate>
      ${reg ? '<div class="field"><label for="aName">Nome</label><input class="input" id="aName" autocomplete="name" placeholder="Come ti chiami?"></div>' : ''}
      <div class="field"><label for="aEmail">Email</label><input class="input" id="aEmail" type="email" autocomplete="email" inputmode="email" required></div>
      <div class="field"><label for="aPass">Password</label><input class="input" id="aPass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="8">${reg ? '<span class="hint">Almeno 8 caratteri.</span>' : ''}</div>
      <p class="auth-err" hidden></p>
      <button class="btn primary wide" id="aGo" type="submit">${reg ? 'Crea account' : 'Accedi'}</button>
    </form>
    <div class="auth-links">
      ${reg ? '<span>Hai già un account? <button class="linkish" id="toLogin" type="button">Accedi</button></span>' : '<span>Non hai un account? <button class="linkish" id="toReg" type="button">Registrati</button></span><button class="linkish" id="forgot" type="button">Password dimenticata?</button>'}
    </div>
    <p class="auth-foot">🔒 I tuoi dati vengono cifrati sul dispositivo con un PIN che conosci solo tu: nemmeno l’amministratore dell’app può leggerli.</p>`);

  r.querySelector('#toReg')?.addEventListener('click', () => showLogin('register'));
  r.querySelector('#toLogin')?.addEventListener('click', () => showLogin('login'));
  r.querySelector('#gBtn')?.addEventListener('click', async e => {
    err(r); busy(e.currentTarget, true, 'Accesso…');
    try { await cloud.loginGoogle(); } catch (x) { err(r, cloud.authError(x)); busy(e.currentTarget, false); }
  });
  r.querySelector('#forgot')?.addEventListener('click', async () => {
    const email = r.querySelector('#aEmail').value.trim();
    if (!email) { err(r, 'Scrivi la tua email qui sopra, poi premi di nuovo “Password dimenticata?”.'); return; }
    try { await cloud.resetPassword(email); err(r); toast('Ti ho inviato un’email per reimpostare la password'); }
    catch (x) { err(r, cloud.authError(x)); }
  });
  r.querySelector('#aForm').addEventListener('submit', async e => {
    e.preventDefault(); err(r);
    const email = r.querySelector('#aEmail').value.trim(), pass = r.querySelector('#aPass').value;
    if (!email || !pass) { err(r, 'Inserisci email e password.'); return; }
    if (reg && pass.length < 8) { err(r, 'La password deve avere almeno 8 caratteri.'); return; }
    const b = r.querySelector('#aGo'); busy(b, true, reg ? 'Creo l’account…' : 'Accesso…');
    try {
      if (reg) await cloud.registerEmail(r.querySelector('#aName').value.trim(), email, pass);
      else await cloud.loginEmail(email, pass);
    } catch (x) { err(r, cloud.authError(x)); busy(b, false); }
  });
}

// ---------- Password obbligatoria dopo l'accesso con Google ----------
export function showSetPassword(onDone) {
  const u = cloud.user;
  const r = show(`
    <div class="auth-user">${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" width="32" height="32" referrerpolicy="no-referrer">` : '<span class="av">👤</span>'}<div><b>${esc(u.displayName || u.email)}</b><span>${esc(u.email || '')}</span></div><button class="linkish" id="out" type="button">Esci</button></div>
    <h1>Crea una password</h1>
    <p class="muted">Ti servirà per entrare dall’app Android, dove l’accesso con Google non è disponibile. Lì userai <b>${esc(u.email)}</b> e questa password.</p>
    <form id="sForm">
      <input type="email" autocomplete="username" value="${esc(u.email)}" hidden>
      <div class="field"><label for="s1">Password</label><input class="input" id="s1" type="password" autocomplete="new-password" autofocus><span class="hint">Almeno 8 caratteri. È diversa dal PIN di cifratura che sceglierai dopo.</span></div>
      <div class="field"><label for="s2">Ripeti password</label><input class="input" id="s2" type="password" autocomplete="new-password"></div>
      <p class="auth-err" hidden></p><button class="btn primary wide" id="sGo" type="submit">Salva password e continua</button>
    </form>`);
  r.querySelector('#out').onclick = () => cloud.logout();
  r.querySelector('#sForm').addEventListener('submit', async e => {
    e.preventDefault(); err(r);
    const p1 = r.querySelector('#s1').value, p2 = r.querySelector('#s2').value;
    if (p1.length < 8) { err(r, 'La password deve avere almeno 8 caratteri.'); return; }
    if (p1 !== p2) { err(r, 'Le due password non coincidono.'); return; }
    const b = r.querySelector('#sGo'); busy(b, true, 'Salvo…');
    try { await cloud.setPassword(p1); toast('Password salvata: puoi usarla anche nell’app Android'); onDone(); }
    catch (x) {
      if (x.code === 'auth/provider-already-linked') { onDone(); return; }
      err(r, cloud.authError(x)); busy(b, false);
    }
  });
}

// ---------- PIN di cifratura ----------
export async function showPassScreen(onDone) {
  const u = cloud.user;
  let exists;
  const r0 = show(`<p class="muted"><span class="spinner"></span> Controllo il tuo archivio…</p>`);
  try { exists = await cloud.vaultExists(); }
  catch (x) {
    r0.querySelector('.auth-card').insertAdjacentHTML('beforeend', `<p class="auth-err">${esc(x.code === 'permission-denied' ? 'Il server ha rifiutato l’accesso: le regole di sicurezza di Firestore non sono ancora configurate.' : (x.message || x))}</p><button class="btn" id="out" type="button">Esci</button>`);
    r0.querySelector('#out').onclick = () => cloud.logout();
    return;
  }
  const who = `<div class="auth-user">${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" width="32" height="32" referrerpolicy="no-referrer">` : '<span class="av">👤</span>'}<div><b>${esc(u.displayName || u.email)}</b><span>${esc(u.email || '')}</span></div><button class="linkish" id="out" type="button">Esci</button></div>`;
  const r = show(exists ? `
    ${who}
    <h1>Sblocca i tuoi dati</h1>
    <p class="muted">Inserisci il PIN di cifratura che hai scelto quando hai creato l’account. Su questo dispositivo te lo chiederò solo questa volta.</p>
    <form id="pForm"><div class="field"><label for="p1">PIN di cifratura</label><input class="input" id="p1" type="password" autocomplete="off" autofocus></div>
    <p class="auth-err" hidden></p><button class="btn primary wide" id="pGo" type="submit">Sblocca</button></form>
    <p class="auth-foot">Hai dimenticato il PIN? Senza PIN i dati nel cloud non sono recuperabili, per nessuno. Puoi però <button class="linkish" id="reset" type="button">ricominciare da zero</button> (i dati cifrati verranno eliminati).</p>`
  : `
    ${who}
    <h1>Scegli il tuo PIN di cifratura</h1>
    <p class="muted">Serve a cifrare i tuoi dati prima che lascino il dispositivo. Ti verrà chiesto una sola volta su ogni nuovo dispositivo.</p>
    <div class="notice warn small"><b>Importante:</b> se lo dimentichi, i dati salvati nel cloud non potranno essere recuperati da nessuno. Annotalo in un posto sicuro (es. il tuo password manager).</div>
    <form id="pForm">
      <div class="field"><label for="p1">PIN o frase segreta</label><input class="input" id="p1" type="password" autocomplete="new-password" autofocus><span class="hint">Almeno 6 caratteri. Una frase lunga è più sicura di un numero.</span></div>
      <div class="field"><label for="p2">Ripeti</label><input class="input" id="p2" type="password" autocomplete="new-password"></div>
      <p class="auth-err" hidden></p><button class="btn primary wide" id="pGo" type="submit">Crea archivio cifrato</button>
    </form>`);
  r.querySelector('#out').onclick = () => cloud.logout();
  r.querySelector('#reset')?.addEventListener('click', async () => {
    if (!confirm('Eliminare definitivamente i dati cifrati di questo account e ricominciare con un nuovo PIN? L’operazione non si può annullare.')) return;
    try { await cloud.wipeVault(); showPassScreen(onDone); } catch (x) { err(r, x.message); }
  });
  r.querySelector('#pForm').addEventListener('submit', async e => {
    e.preventDefault(); err(r);
    const p1 = r.querySelector('#p1').value;
    const b = r.querySelector('#pGo');
    if (exists) {
      if (!p1) return;
      busy(b, true, 'Verifico…');
      if (await cloud.unlock(p1)) onDone();
      else { err(r, 'PIN errato.'); busy(b, false); }
    } else {
      const p2 = r.querySelector('#p2').value;
      if (p1.length < 6) { err(r, 'Usa almeno 6 caratteri.'); return; }
      if (p1 !== p2) { err(r, 'I due PIN non coincidono.'); return; }
      busy(b, true, 'Creo l’archivio…');
      try { await cloud.createVault(p1); onDone(); }
      catch (x) { err(r, x.message || String(x)); busy(b, false); }
    }
  });
}

export function showConfigMissing() {
  show(`<h1>Configurazione mancante</h1><p class="muted">Inserisci i dati del progetto Firebase nel file <code class="k">js/firebase-config.js</code>. Le istruzioni sono nel README.</p>`);
}
