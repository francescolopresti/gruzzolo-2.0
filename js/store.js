// Stato dell'app, persistenza locale, merge per la sincronizzazione e calcoli
import { uid, todayISO, monthOf, addInterval, sum, round2, curMonth, FREQ } from './util.js';
import { DEFAULT_CATEGORIES, merchantKey } from './categorize.js';

const LEGACY_KEY = 'gruzzolo:data:v1';
let KEY = LEGACY_KEY;
export const COLLECTIONS = ['accounts', 'transactions', 'categories', 'subscriptions', 'investments', 'assets', 'snapshots'];

export let state = null;
const listeners = new Set();
export const onChange = fn => listeners.add(fn);
const emit = src => listeners.forEach(f => { try { f(src); } catch (e) { console.error(e); } });

function defaults() {
  return {
    version: 1,
    meta: { createdAt: Date.now(), updatedAt: 0 },
    prefs: { currency: 'EUR', updatedAt: 0 },
    accounts: [{ id: 'acc_main', name: 'Conto corrente', type: 'bank', initialBalance: 0, icon: '🏦', updatedAt: 1 }],
    transactions: [],
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    subscriptions: [],
    investments: [],
    assets: [],
    snapshots: [],
    rules: {},
  };
}

function ensureShape() {
  const d = defaults();
  for (const c of COLLECTIONS) if (!Array.isArray(state[c])) state[c] = [];
  state.rules ||= {};
  state.prefs ||= d.prefs;
  state.meta ||= d.meta;
  // aggiunge eventuali nuove categorie predefinite introdotte in versioni successive
  for (const c of DEFAULT_CATEGORIES) if (!state.categories.some(x => x.id === c.id)) state.categories.push({ ...c });
  if (!state.accounts.some(a => a.id === 'acc_main')) state.accounts.push(d.accounts[0]);
}

// Ogni account ha la propria copia locale
export function load(uid) {
  KEY = uid ? `${LEGACY_KEY}:${uid}` : LEGACY_KEY;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
  if (!state || typeof state !== 'object') state = defaults();
  ensureShape();
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error('Salvataggio locale fallito', e); }
}

export function commit(src = 'local') {
  state.meta.updatedAt = Date.now();
  updateSnapshot();
  persist();
  emit(src);
}

export function replaceState(next, src = 'sync') {
  state = next;
  ensureShape();
  updateSnapshot();
  persist();
  emit(src);
}

// ---------- CRUD ----------
export const list = coll => state[coll].filter(x => !x.deleted);
export const get = (coll, id) => state[coll].find(x => x.id === id && !x.deleted);

export function upsert(coll, obj, { silent = false } = {}) {
  const o = { ...obj, updatedAt: Date.now() };
  if (!o.id) o.id = uid();
  const i = state[coll].findIndex(x => x.id === o.id);
  if (i >= 0) state[coll][i] = { ...state[coll][i], ...o }; else state[coll].push(o);
  if (!silent) commit();
  return o;
}

export function remove(coll, id, { silent = false } = {}) {
  const i = state[coll].findIndex(x => x.id === id);
  if (i >= 0) state[coll][i] = { id, deleted: true, updatedAt: Date.now() }; // tombstone leggera
  if (!silent) commit();
}

export function setPrefs(p) { state.prefs = { ...state.prefs, ...p, updatedAt: Date.now() }; commit(); }

export function learnRule(desc, catId) {
  const k = merchantKey(desc);
  if (!k || k.length < 2) return;
  if (state.rules[k]?.c === catId) return;
  state.rules[k] = { c: catId, t: Date.now() };
}

// ---------- Merge (sync) ----------
export function mergeData(a, b) {
  const out = { version: 1, meta: { createdAt: Math.min(a.meta?.createdAt || Date.now(), b.meta?.createdAt || Date.now()), updatedAt: Math.max(a.meta?.updatedAt || 0, b.meta?.updatedAt || 0) } };
  for (const c of COLLECTIONS) {
    const m = new Map();
    for (const x of a[c] || []) m.set(x.id, x);
    for (const x of b[c] || []) {
      const y = m.get(x.id);
      if (!y || (x.updatedAt || 0) > (y.updatedAt || 0)) m.set(x.id, x);
    }
    out[c] = [...m.values()];
  }
  out.rules = { ...(a.rules || {}) };
  for (const [k, v] of Object.entries(b.rules || {})) if (!out.rules[k] || v.t > out.rules[k].t) out.rules[k] = v;
  out.prefs = (a.prefs?.updatedAt || 0) >= (b.prefs?.updatedAt || 0) ? a.prefs : b.prefs;
  return out;
}

export function signature(d) {
  if (!d) return '';
  const parts = COLLECTIONS.map(c => (d[c] || []).map(x => `${x.id}:${x.updatedAt || 0}`).sort().join(','));
  parts.push(Object.entries(d.rules || {}).map(([k, v]) => `${k}:${v.t}`).sort().join(','));
  parts.push(String(d.prefs?.updatedAt || 0));
  return parts.join('|');
}

// ---------- Calcoli ----------
export const catById = id => state.categories.find(c => c.id === id && !c.deleted);
export const catName = id => catById(id)?.name || 'Senza categoria';
export const catIcon = id => catById(id)?.icon || '❔';
export const isNoSpend = id => !!catById(id)?.noSpend;

export function balances(upTo) {
  const b = {};
  for (const a of list('accounts')) b[a.id] = +a.initialBalance || 0;
  for (const t of list('transactions')) {
    if (upTo && t.date > upTo) continue;
    const amt = +t.amount || 0;
    if (t.type === 'expense') b[t.accountId] = (b[t.accountId] || 0) - amt;
    else if (t.type === 'income') b[t.accountId] = (b[t.accountId] || 0) + amt;
    else if (t.type === 'transfer') {
      b[t.accountId] = (b[t.accountId] || 0) - amt;
      b[t.toAccountId] = (b[t.toAccountId] || 0) + amt;
    }
  }
  return b;
}

export function investmentsValue() {
  let value = 0, cost = 0;
  for (const i of list('investments')) {
    value += (+i.quantity || 0) * (+i.currentPrice || 0);
    cost += (+i.quantity || 0) * (+i.avgPrice || 0);
  }
  return { value: round2(value), cost: round2(cost) };
}

export function netWorth() {
  const accIds = new Set(list('accounts').map(a => a.id));
  const b = balances();
  const cash = sum(Object.entries(b).filter(([id]) => accIds.has(id)).map(([, v]) => v));
  const inv = investmentsValue().value;
  const assets = sum(list('assets').filter(a => !a.liability).map(a => +a.value));
  const debts = sum(list('assets').filter(a => a.liability).map(a => +a.value));
  return { cash: round2(cash), inv, assets: round2(assets), debts: round2(debts), total: round2(cash + inv + assets - debts) };
}

// Una "foto" del patrimonio per mese (aggiornata durante il mese) per il grafico storico
function updateSnapshot() {
  const ym = curMonth();
  const nw = netWorth();
  const id = 'snap_' + ym;
  const ex = state.snapshots.find(s => s.id === id);
  if (ex && !ex.deleted && ex.total === nw.total && ex.inv === nw.inv) return;
  const o = { id, month: ym, ...nw, updatedAt: Date.now() };
  if (ex) Object.assign(ex, o); else state.snapshots.push(o);
}

export function txInMonth(ym) { return list('transactions').filter(t => monthOf(t.date) === ym); }

export function monthStats(ym) {
  const txs = txInMonth(ym);
  let income = 0, expense = 0, saved = 0;
  const byCat = {};
  for (const t of txs) {
    const a = +t.amount || 0;
    if (t.type === 'income') income += a;
    else if (t.type === 'expense') {
      if (isNoSpend(t.categoryId)) { saved += a; continue; }
      expense += a;
      byCat[t.categoryId || 'none'] = (byCat[t.categoryId || 'none'] || 0) + a;
    }
  }
  return { ym, income: round2(income), expense: round2(expense), invested: round2(saved), net: round2(income - expense), rate: income > 0 ? (income - expense) / income : null, byCat, count: txs.length };
}

export function subsMonthly() {
  return round2(sum(list('subscriptions').filter(s => s.active !== false).map(s => (+s.amount || 0) * (FREQ[s.frequency]?.perMonth ?? 1))));
}

// Registra automaticamente gli abbonamenti scaduti (ID deterministici → niente doppioni tra dispositivi)
export function processSubscriptions() {
  const today = todayISO();
  let created = 0, changed = false;
  for (const s of list('subscriptions')) {
    if (s.active === false || !s.autoPost || !s.nextDate) continue;
    let next = s.nextDate, guard = 0;
    while (next <= today && guard++ < 36) {
      const id = `sub_${s.id}_${next}`;
      if (!state.transactions.some(t => t.id === id)) {
        state.transactions.push({ id, type: 'expense', amount: +s.amount, date: next, description: s.name, categoryId: s.categoryId, accountId: s.accountId || 'acc_main', subscriptionId: s.id, note: 'Registrato automaticamente', updatedAt: Date.now() });
        created++;
      }
      next = addInterval(next, s.frequency, s.anchorDay);
    }
    if (next !== s.nextDate) { s.nextDate = next; s.updatedAt = Date.now(); changed = true; }
  }
  if (created || changed) commit();
  return created;
}

// Cancella tutto con "tombstone", così la cancellazione si propaga anche agli altri dispositivi
export function wipeAll() {
  const t = Date.now();
  const d = defaults();
  for (const c of COLLECTIONS) {
    state[c] = state[c].map(x => {
      const def = (d[c] || []).find(y => y.id === x.id);
      return def ? { ...def, updatedAt: t } : { id: x.id, deleted: true, updatedAt: t };
    });
  }
  commit();
}
export function exportJSON() { return JSON.stringify({ app: 'gruzzolo', exportedAt: new Date().toISOString(), data: state }, null, 2); }
export function importJSON(text, mode = 'merge') {
  const j = JSON.parse(text);
  const d = j.data || j;
  if (!d || !Array.isArray(d.transactions)) throw new Error('File non valido');
  replaceState(mode === 'replace' ? d : mergeData(state, d), 'local');
}

// Dati della versione precedente (senza account) presenti su questo dispositivo
export function legacyData() {
  try {
    const d = JSON.parse(localStorage.getItem(LEGACY_KEY));
    return d && Array.isArray(d.transactions) && d.transactions.some(t => !t.deleted) ? d : null;
  } catch { return null; }
}
// La versione 1 di Gruzzolo resta installabile e usa gli stessi dati locali: non li cancello,
// ricordo solo che per questo account la proposta di importazione è già stata gestita.
const legacyFlag = uid => `gruzzolo2:legacyHandled:${uid}`;
export function clearLegacy(uid) { localStorage.setItem(legacyFlag(uid), '1'); }
export const legacyHandled = uid => !!localStorage.getItem(legacyFlag(uid));
export function mergeIn(d) { replaceState(mergeData(state, d), 'local'); }
export function clearLocal() { localStorage.removeItem(KEY); state = null; }
export const isEmpty = () => !list('transactions').length && !list('subscriptions').length && !list('investments').length && !list('assets').length;
