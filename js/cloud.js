// Account (Firebase Auth) + archivio cloud cifrato end-to-end (Firestore).
// Struttura su Firestore, accessibile solo al proprietario (vedi firestore.rules):
//   users/{uid}/vault/meta      { v, kdf, iter, salt, iv, n, rev, updatedAt, device, size }
//   users/{uid}/vault/chunk_{i} { d }   ← testo cifrato AES-256-GCM, a blocchi da ~900 KB
import * as fb from '../vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';
import { state, mergeData, signature, replaceState, onChange } from './store.js';
import { b64, unb64 } from './crypto.js';
import { debounce } from './util.js';

const CHUNK = 900_000;
const ITER = 310_000;
let app, auth, db;
export let user = null;

// ---------------- Account ----------------
export function initFirebase() {
  app = fb.initializeApp(firebaseConfig);
  auth = fb.getAuth(app);
  db = fb.getFirestore(app);
  auth.languageCode = 'it';
  return new Promise(res => {
    let first = true;
    fb.onAuthStateChanged(auth, u => {
      user = u;
      if (first) { first = false; res(u); }
      else authListeners.forEach(f => f(u));
    });
    fb.getRedirectResult(auth).catch(e => console.warn('redirect', e));
  });
}
const authListeners = new Set();
export const onAuth = fn => authListeners.add(fn);

export const googleAvailable = () => !window.Capacitor; // Google non consente il login dentro le WebView (APK)

export async function loginGoogle() {
  const p = new fb.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { await fb.signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await fb.signInWithRedirect(auth, p);
    else throw e;
  }
}
export async function loginEmail(email, pass) { await fb.signInWithEmailAndPassword(auth, email, pass); }
export async function registerEmail(name, email, pass) {
  const c = await fb.createUserWithEmailAndPassword(auth, email, pass);
  if (name) await fb.updateProfile(c.user, { displayName: name });
  fb.sendEmailVerification(c.user).catch(() => {});
}
export const resetPassword = email => fb.sendPasswordResetEmail(auth, email);

// Chi entra con Google deve avere anche una password, per poter accedere dall'APK (dove Google non è disponibile)
export const hasPassword = u => (u?.providerData || []).some(p => p.providerId === 'password');
export const needsPassword = u => !!u && !hasPassword(u);
export async function setPassword(pass) {
  const u = auth.currentUser;
  await fb.linkWithCredential(u, fb.EmailAuthProvider.credential(u.email, pass));
  await fb.reload(u);
  user = auth.currentUser;
}
export async function logout() { stopSync(); await fb.signOut(auth); }

export function authError(e) {
  const m = {
    'auth/invalid-email': 'Indirizzo email non valido.',
    'auth/user-not-found': 'Nessun account con questa email.',
    'auth/wrong-password': 'Password errata.',
    'auth/invalid-credential': 'Email o password errati.',
    'auth/invalid-login-credentials': 'Email o password errati.',
    'auth/email-already-in-use': 'Esiste già un account con questa email: accedi.',
    'auth/weak-password': 'Password troppo debole: usa almeno 8 caratteri.',
    'auth/too-many-requests': 'Troppi tentativi. Riprova tra qualche minuto.',
    'auth/network-request-failed': 'Connessione assente. Controlla la rete.',
    'auth/popup-closed-by-user': 'Accesso annullato.',
    'auth/cancelled-popup-request': 'Accesso annullato.',
    'auth/unauthorized-domain': 'Questo indirizzo non è autorizzato nel progetto Firebase (Authentication → Settings → Authorized domains).',
    'auth/operation-not-allowed': 'Metodo di accesso non attivo nel progetto Firebase.',
    'auth/requires-recent-login': 'Per sicurezza, esci e rientra prima di questa operazione.',
    'auth/provider-already-linked': 'Questo account ha già una password.',
    'auth/credential-already-in-use': 'Questa email è già usata da un altro account.',
  };
  return m[e?.code] || e?.message || String(e);
}

// ---------------- Passphrase (PIN di cifratura) ----------------
const passKey = () => `gruzzolo:pass:${user?.uid}`;
export const getPass = () => localStorage.getItem(passKey()) || '';
const setPass = p => localStorage.setItem(passKey(), p);
export const forgetPass = () => localStorage.removeItem(passKey());

const enc = new TextEncoder(), dec = new TextDecoder();
const keyCache = new Map();
async function key(pass, salt, iter) {
  const k = `${iter}|${salt}|${pass}`;
  if (keyCache.has(k)) return keyCache.get(k);
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const kk = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache.set(k, kk);
  return kk;
}

const vaultRef = id => fb.doc(db, 'users', user.uid, 'vault', id);

// Legge l'archivio in modo consistente (transazione di sola lettura)
async function readVault() {
  return fb.runTransaction(db, async tx => {
    const m = await tx.get(vaultRef('meta'));
    if (!m.exists()) return { meta: null, ct: null };
    const meta = m.data();
    let ct = '';
    for (let i = 0; i < meta.n; i++) { const c = await tx.get(vaultRef('chunk_' + i)); ct += c.data()?.d || ''; }
    return { meta, ct };
  });
}

async function decryptVault(meta, ct, pass) {
  const k = await key(pass, meta.salt, meta.iter || ITER);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(meta.iv) }, k, unb64(ct));
  return JSON.parse(dec.decode(pt));
}

// Scrive con controllo di concorrenza: fallisce se nel frattempo un altro dispositivo ha scritto
async function writeVault(data, pass, prevMeta, saltOverride) {
  const salt = saltOverride || prevMeta?.salt || b64(crypto.getRandomValues(new Uint8Array(16)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await key(pass, salt, ITER);
  const ct = b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(data))));
  const chunks = [];
  for (let i = 0; i < ct.length; i += CHUNK) chunks.push(ct.slice(i, i + CHUNK));
  const expected = prevMeta?.rev ?? null;
  return fb.runTransaction(db, async tx => {
    const m = await tx.get(vaultRef('meta'));
    const cur = m.exists() ? m.data().rev : null;
    if (cur !== expected) return 'conflict';
    const oldN = m.exists() ? m.data().n : 0;
    chunks.forEach((d, i) => tx.set(vaultRef('chunk_' + i), { d }));
    for (let i = chunks.length; i < oldN; i++) tx.delete(vaultRef('chunk_' + i));
    const meta = { v: 1, kdf: 'PBKDF2-SHA256', cipher: 'AES-256-GCM', iter: ITER, salt, iv: b64(iv), n: chunks.length, rev: (cur || 0) + 1, updatedAt: Date.now(), device: deviceName(), size: ct.length };
    tx.set(vaultRef('meta'), meta);
    lastRev = meta.rev;
    return 'ok';
  });
}

const deviceName = () => (/Android/i.test(navigator.userAgent) ? 'Android' : /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone' : 'PC');

// Esiste già un archivio cloud per questo account?
export async function vaultExists() { return (await fb.getDoc(vaultRef('meta'))).exists(); }

// Verifica la passphrase su un archivio esistente (true/false)
export async function unlock(pass) {
  const { meta, ct } = await readVault();
  if (!meta) { setPass(pass); return true; }
  try { await decryptVault(meta, ct, pass); setPass(pass); return true; } catch { return false; }
}

// Primo accesso: crea l'archivio con i dati locali attuali
export async function createVault(pass) {
  setPass(pass);
  const r = await writeVault(JSON.parse(JSON.stringify(state)), pass, null);
  if (r === 'conflict') throw new Error('Esiste già un archivio per questo account: ricarica la pagina.');
}

// Cambia la passphrase: ricifra tutto con un nuovo sale; gli altri dispositivi la chiederanno di nuovo
export async function changePass(oldPass, newPass) {
  const { meta, ct } = await readVault();
  const remote = meta ? await decryptVault(meta, ct, oldPass) : null; // lancia se la vecchia è errata
  const data = remote ? mergeData(JSON.parse(JSON.stringify(state)), remote) : JSON.parse(JSON.stringify(state));
  const r = await writeVault(data, newPass, meta, b64(crypto.getRandomValues(new Uint8Array(16))));
  if (r === 'conflict') throw new Error('Modifica in corso da un altro dispositivo, riprova.');
  setPass(newPass);
}

// Elimina l'archivio cifrato (es. PIN dimenticato)
export async function wipeVault() {
  const { meta } = await readVault();
  const b = fb.writeBatch(db);
  for (let i = 0; i < (meta?.n || 0); i++) b.delete(vaultRef('chunk_' + i));
  if (meta) b.delete(vaultRef('meta'));
  await b.commit();
  forgetPass();
}

// Elimina archivio cloud + account (diritto alla cancellazione)
export async function deleteAccount() {
  stopSync();
  await wipeVault();
  await fb.deleteUser(auth.currentUser);
}

// ---------------- Sincronizzazione ----------------
export const status = { state: 'off', msg: '', last: 0 };
const statusListeners = new Set();
export const onStatus = fn => statusListeners.add(fn);
function setStatus(s, msg = '') { status.state = s; status.msg = msg; if (s === 'ok') status.last = Date.now(); statusListeners.forEach(f => f(status)); }
export const needPassListeners = new Set();

let lastRev = null, unsub = null, running = null, again = false, timer = null;

export function syncNow() {
  if (!user || !getPass()) return Promise.resolve();
  if (running) { again = true; return running; }
  running = doSync().finally(() => { running = null; if (again) { again = false; scheduleSync(); } });
  return running;
}
export const scheduleSync = debounce(() => syncNow(), 1500);

async function doSync() {
  if (!navigator.onLine) { setStatus('offline', 'Offline: sincronizzo appena torna la rete'); return; }
  setStatus('syncing');
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { meta, ct } = await readVault();
      let remote = null;
      if (meta) {
        try { remote = await decryptVault(meta, ct, getPass()); }
        catch { forgetPass(); setStatus('error', 'Il PIN di cifratura è cambiato su un altro dispositivo'); needPassListeners.forEach(f => f()); return; }
      }
      const base = JSON.parse(JSON.stringify(state));
      const merged = remote ? mergeData(base, remote) : base;
      const sig = signature(merged);
      if (!remote || sig !== signature(remote)) {
        if (await writeVault(merged, getPass(), meta) === 'conflict') continue;
      } else lastRev = meta.rev;
      const finalData = mergeData(state, merged);
      if (signature(finalData) !== signature(state)) replaceState(finalData, 'sync');
      if (signature(state) !== sig) again = true;
      setStatus('ok');
      return;
    }
    throw new Error('Troppi conflitti, riprovo tra poco');
  } catch (e) {
    console.error(e);
    setStatus('error', e.code === 'permission-denied' ? 'Accesso negato dal server (regole Firestore)' : (e.message || String(e)));
  }
}

export function startSync() {
  stopSync();
  // aggiornamento in tempo reale: appena un altro dispositivo salva, scarico le modifiche
  unsub = fb.onSnapshot(vaultRef('meta'), snap => {
    const rev = snap.exists() ? snap.data().rev : null;
    if (rev !== lastRev && !snap.metadata.hasPendingWrites) syncNow();
  }, e => console.warn('snapshot', e));
  timer = setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 120000);
  syncNow();
}
export function stopSync() { unsub?.(); unsub = null; clearInterval(timer); lastRev = null; setStatus('off'); }

let wired = false;
export function wireSync() {
  if (wired) return; wired = true;
  onChange(src => { if (src !== 'sync' && user && getPass()) scheduleSync(); });
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
}
