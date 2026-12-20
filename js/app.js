import { load, onChange, state, processSubscriptions, legacyData, clearLegacy, legacyHandled, mergeIn, clearLocal } from './store.js';
import { setCurrency, esc, toast } from './util.js';
import { ROUTES, syncLine } from './views.js';
import { initModal, isModalOpen, openSheet, openModal, closeModal } from './ui.js';
import { txForm } from './forms.js';
import * as cloud from './cloud.js';
import { destroyAll } from './charts.js';
import { isFirebaseConfigured } from './firebase-config.js';
import { showLogin, showPassScreen, showSetPassword, hideAuth, showConfigMissing } from './auth-ui.js';

const view = document.getElementById('view');
const routeName = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0]; return ROUTES[r] ? r : 'dashboard'; };

function renderNav() {
  const cur = routeName();
  document.getElementById('sidenav').innerHTML = Object.entries(ROUTES).map(([k, r]) => `<a class="nav-item ${k === cur ? 'active' : ''}" href="#/${k}"><span class="ni">${r.icon}</span>${r.title}</a>`).join('');
  const bn = [['dashboard', '🏠', 'Home'], ['movimenti', '↕️', 'Movimenti'], null, ['analisi', '✨', 'Analisi']];
  document.getElementById('bottomnav').innerHTML = bn.map(x => x ? `<a href="#/${x[0]}" class="${x[0] === cur ? 'active' : ''}"><span class="bi">${x[1]}</span>${x[2]}</a>` : '<span class="spacer"></span>').join('')
    + `<button type="button" id="more" class="${['budget', 'abbonamenti', 'investimenti', 'patrimonio', 'impostazioni'].includes(cur) ? 'active' : ''}"><span class="bi">☰</span>Altro</button>`;
  document.getElementById('more').onclick = () => openSheet(Object.entries(ROUTES).map(([k, r]) => `<a class="nav-item ${k === cur ? 'active' : ''}" href="#/${k}"><span class="ni">${r.icon}</span>${r.title}</a>`).join(''));
  document.getElementById('pageTitle').textContent = cur === 'dashboard' ? 'Gruzzolo' : ROUTES[cur].title;
  const u = cloud.user;
  document.getElementById('userBox').innerHTML = u ? `<a class="user-chip" href="#/impostazioni" title="Account">${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" width="28" height="28" referrerpolicy="no-referrer">` : `<span class="av">${esc((u.displayName || u.email || '?')[0].toUpperCase())}</span>`}<span class="nm">${esc(u.displayName || u.email)}</span></a>` : '';
}

function render() {
  destroyAll();
  renderNav();
  const r = ROUTES[routeName()];
  try { r.render(view); }
  catch (e) { console.error(e); view.innerHTML = `<div class="card"><h3>Qualcosa è andato storto</h3><pre class="small">${esc(e.stack || e.message)}</pre></div>`; }
  document.title = `${r.title} · Gruzzolo 2.0`;
}

function paintSync() {
  const s = cloud.status;
  const label = { off: 'Non connesso', idle: 'In attesa', syncing: 'Sincronizzo…', ok: 'Sincronizzato', error: 'Errore sync', offline: 'Offline' }[s.state] || '';
  for (const id of ['syncPillTop', 'syncPillSide']) {
    const el = document.getElementById(id);
    el.className = `sync-pill ${s.state}`;
    el.innerHTML = `<span class="dot"></span>${label}`;
    el.title = s.msg || label;
  }
  const line = document.getElementById('sStatus');
  if (line) line.innerHTML = syncLine();
}

let started = false;
function startApp() {
  hideAuth();
  if (!started) {
    started = true;
    window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
    onChange(src => {
      setCurrency(state.prefs.currency);
      const a = document.activeElement;
      if (src === 'sync' && a && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
      const y = window.scrollY; render(); window.scrollTo(0, y);
    });
    cloud.onStatus(paintSync);
    for (const id of ['syncPillTop', 'syncPillSide']) document.getElementById(id).onclick = () => cloud.syncNow();
    document.getElementById('fab').onclick = () => txForm();
    document.addEventListener('keydown', e => {
      if (e.key === 'n' && !isModalOpen() && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !e.metaKey && !e.ctrlKey && document.getElementById('auth').hidden) { e.preventDefault(); txForm(); }
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', render);
    cloud.needPassListeners.add(() => showPassScreen(() => { startApp(); cloud.syncNow(); }));
    cloud.wireSync();
  }
  setCurrency(state.prefs.currency);
  render();
  paintSync();
  (async () => {
    cloud.startSync();
    await cloud.syncNow();
    processSubscriptions();
    offerLegacyImport();
  })();
  if (new URLSearchParams(location.search).get('add')) setTimeout(() => txForm(), 300);
}

// Dati della versione senza account rimasti su questo dispositivo
function offerLegacyImport() {
  const uid = cloud.user.uid;
  const d = legacyData();
  if (!d || legacyHandled(uid)) return;
  const n = d.transactions.filter(t => !t.deleted).length;
  const body = openModal('Dati trovati su questo dispositivo', `
    <p style="line-height:1.5;margin-top:4px">Su questo dispositivo ci sono <b>${n} movimenti</b> salvati con il primo Gruzzolo. Vuoi copiarli nel tuo account <b>${esc(cloud.user.email || '')}</b>? Il vecchio Gruzzolo resta com’è.</p>
    <div class="form-foot"><button class="btn ghost" id="lgDel" type="button">Non importare</button><div class="actions"><button class="btn" id="lgLater" type="button">Più tardi</button><button class="btn primary" id="lgYes" type="button">Importa</button></div></div>`);
  body.querySelector('#lgYes').onclick = () => { mergeIn(d); clearLegacy(uid); closeModal(); toast(`${n} movimenti importati nel tuo account`); };
  body.querySelector('#lgDel').onclick = () => { clearLegacy(uid); closeModal(); };
  body.querySelector('#lgLater').onclick = closeModal;
}

export async function doLogout() {
  try { await cloud.syncNow(); } catch { /* */ }
  clearLocal();      // nessuna copia in chiaro resta sul dispositivo
  cloud.forgetPass();
  await cloud.logout();
}

async function boot() {
  initModal();
  if (!isFirebaseConfigured()) { showConfigMissing(); return; }
  const u = await cloud.initFirebase();
  cloud.onAuth(() => location.reload()); // login/logout → riparto puliti
  if (!u) { showLogin(); return; }
  load(u.uid);
  const afterPassword = () => { if (!cloud.getPass()) showPassScreen(startApp); else startApp(); };
  if (cloud.needsPassword(u)) showSetPassword(afterPassword);
  else afterPassword();
}
boot();

if ('serviceWorker' in navigator && !window.Capacitor && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
}
