// Pagine dell'app
import { state, list, get, upsert, commit, monthStats, netWorth, balances, investmentsValue, subsMonthly, catById, catName, catIcon, setPrefs, exportJSON, importJSON, wipeAll, isNoSpend } from './store.js';
import { esc, money, money0, pct, monthLabel, dayLabel, addMonths, curMonth, todayISO, daysBetween, FREQ, sum, round2, toast, download, miniMarkdown, shortDate, setCurrency, daysInMonth, toISO } from './util.js';
import { ui, openModal, closeModal, confirmDlg } from './ui.js';
import { txForm, subForm, invForm, accountForm, assetForm, categoryForm, importWizard, catOptions, accOptions, INV_TYPES, ACC_TYPES } from './forms.js';
import { analyze, askAI, getAiCfg, setAiCfg, detectRecurring, topMerchants } from './insights.js';
import { incomeExpenseChart, lineChart, destroyAll } from './charts.js';
import * as cloud from './cloud.js';
import { clearLocal } from './store.js';

export const ROUTES = {
  dashboard: { title: 'Panoramica', icon: '🏠', render: dashboard },
  movimenti: { title: 'Movimenti', icon: '↕️', render: movimenti },
  budget: { title: 'Budget', icon: '🎯', render: budget },
  abbonamenti: { title: 'Abbonamenti', icon: '🔁', render: abbonamenti },
  investimenti: { title: 'Investimenti', icon: '📈', render: investimenti },
  patrimonio: { title: 'Patrimonio', icon: '🏛️', render: patrimonio },
  analisi: { title: 'Analisi AI', icon: '✨', render: analisi },
  impostazioni: { title: 'Impostazioni', icon: '⚙️', render: impostazioni },
};

const monthNav = () => `<div class="month-nav"><button type="button" data-m="-1" aria-label="Mese precedente">‹</button><span>${monthLabel(ui.month)}</span><button type="button" data-m="1" aria-label="Mese successivo">›</button></div>`;
function bindMonthNav(root, rerender) {
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { ui.month = addMonths(ui.month, +b.dataset.m); rerender(); });
}
const empty = (icon, text, btn = '') => `<div class="empty"><div class="big">${icon}</div><div>${text}</div>${btn ? `<div class="mt">${btn}</div>` : ''}</div>`;

function txRow(t) {
  const acc = get('accounts', t.accountId);
  let icon, title, sub, amt;
  if (t.type === 'transfer') {
    const to = get('accounts', t.toAccountId);
    icon = '↔️'; title = t.description || 'Trasferimento';
    sub = `${esc(acc?.name || '?')} → ${esc(to?.name || '?')}`;
    amt = `<span class="muted">${money(t.amount)}</span>`;
  } else {
    icon = catIcon(t.categoryId); title = t.description || catName(t.categoryId);
    sub = [catName(t.categoryId), acc?.name, t.subscriptionId ? '🔁 abbonamento' : '', t.note && t.note !== 'Importato' && t.note !== 'Registrato automaticamente' ? t.note : ''].filter(Boolean).map(esc).join(' · ');
    amt = t.type === 'income' ? `<span class="pos">+${money(t.amount)}</span>` : `−${money(t.amount)}`;
  }
  return `<button class="row" type="button" data-tx="${t.id}"><span class="ic">${icon}</span><span class="body"><div class="t1">${esc(title)}</div><div class="t2">${sub}</div></span><span class="amt">${amt}</span></button>`;
}
function bindTx(root) { root.querySelectorAll('[data-tx]').forEach(b => b.onclick = () => txForm(b.dataset.tx)); }

function catBars(byCat, total, limit = 99, budgets = false) {
  const rows = Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return empty('🧾', 'Nessuna spesa in questo periodo');
  const max = rows[0][1];
  const shown = rows.slice(0, limit);
  const rest = rows.slice(limit);
  if (rest.length) shown.push(['__rest', sum(rest.map(r => r[1]))]);
  return `<div class="hbars">${shown.map(([id, v]) => {
    const c = catById(id);
    const b = budgets && c?.budget > 0 ? +c.budget : 0;
    return `<div class="hbar" title="${esc(id === '__rest' ? 'Altre' : catName(id))}: ${money(v)}"><span class="ic">${id === '__rest' ? '…' : catIcon(id)}</span><div class="nm"><span>${esc(id === '__rest' ? `Altre ${rest.length} categorie` : catName(id))}</span><span class="faint small">${pct(total ? v / total : 0)}</span></div><span class="amt">${money0(v)}</span><div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div></div>`;
  }).join('')}</div>`;
}

function insightHtml(i) {
  return `<div class="insight ${i.level}"><span class="ii">${i.icon}</span><div><div class="it">${esc(i.title)}</div><div class="ix">${esc(i.text)}</div>${i.saving > 0 && i.level !== 'good' ? `<span class="tag">Potenziale: ${money0(i.saving)}/mese</span>` : ''}</div></div>`;
}

// ============ PANORAMICA ============
function dashboard(root) {
  const ym = ui.month;
  const s = monthStats(ym), p = monthStats(addMonths(ym, -1)), nw = netWorth();
  const dExp = p.expense ? s.expense / p.expense - 1 : null;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(ym, i - 11));
  const ms = months.map(monthStats);
  const budgeted = list('categories').filter(c => c.type === 'expense' && +c.budget > 0);
  const { insights } = analyze(ym);
  const subs = list('subscriptions').filter(x => x.active !== false).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5);
  const recent = list('transactions').sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt - a.updatedAt)).slice(0, 7);

  root.innerHTML = `
    <div class="page-head"><div><h1>Ciao${cloud.user?.displayName ? ' ' + esc(cloud.user.displayName.split(' ')[0]) : ''} 👋</h1><div class="sub">Ecco come vanno le tue finanze</div></div>${monthNav()}</div>
    <div class="grid g-4">
      <a class="card stat hero" href="#/patrimonio" style="text-decoration:none;color:inherit"><div class="label">🏛️ Patrimonio netto</div><div class="value">${money0(nw.total)}</div><div class="delta">Liquidità ${money0(nw.cash)} · Investimenti ${money0(nw.inv)}</div></a>
      <div class="card stat"><div class="label">⬆️ Entrate</div><div class="value pos">${money0(s.income)}</div><div class="delta">${p.income ? `Mese prima: ${money0(p.income)}` : '&nbsp;'}</div></div>
      <div class="card stat"><div class="label">⬇️ Uscite</div><div class="value">${money0(s.expense)}</div><div class="delta">${dExp == null ? '&nbsp;' : `${dExp > 0 ? '▲' : '▼'} ${pct(Math.abs(dExp))} rispetto al mese prima`}</div></div>
      <div class="card stat"><div class="label">🐷 Risparmio</div><div class="value ${s.net >= 0 ? 'pos' : ''}">${money0(s.net)}</div><div class="delta">${s.rate == null ? 'Nessuna entrata registrata' : `Tasso di risparmio ${pct(s.rate)}`}${s.invested ? ` · investiti ${money0(s.invested)}` : ''}</div></div>
    </div>
    <div class="grid g-3 mt">
      <div class="card span-2"><h3>Entrate e uscite · ultimi 12 mesi</h3>
        <div class="legend"><span><i style="background:var(--series-1)"></i>Entrate</span><span><i style="background:var(--series-2)"></i>Uscite</span></div>
        <div class="chart-box"><canvas id="chIE" role="img" aria-label="Grafico a barre di entrate e uscite negli ultimi 12 mesi"></canvas></div></div>
      <div class="card"><h3>Spese per categoria <a href="#/budget">Budget →</a></h3>${catBars(s.byCat, s.expense, 6)}</div>
    </div>
    <div class="grid g-3 mt">
      <div class="card"><h3>Budget del mese <a href="#/budget">Gestisci</a></h3>${budgeted.length ? budgetBars(budgeted.slice(0, 6), s) : empty('🎯', 'Nessun budget impostato', '<a class="btn sm" href="#/budget">Imposta i budget</a>')}</div>
      <div class="card"><h3>Analisi rapida <a href="#/analisi">Dettagli →</a></h3>${insights.slice(0, 3).map(insightHtml).join('') || empty('✨', 'Tutto sotto controllo')}</div>
      <div class="card"><h3>Prossimi rinnovi <a href="#/abbonamenti">Tutti</a></h3>${subs.length ? `<div>${subs.map(x => { const dd = daysBetween(todayISO(), x.nextDate); return `<div class="kv"><span>${esc(x.name)} <span class="faint small">· ${dd <= 0 ? 'oggi' : dd === 1 ? 'domani' : `tra ${dd} gg`}</span></span><b>${money(x.amount)}</b></div>`; }).join('')}<div class="kv"><span class="muted">Totale mensile</span><b>${money(subsMonthly())}</b></div></div>` : empty('🔁', 'Nessun abbonamento', '<a class="btn sm" href="#/abbonamenti">Aggiungi</a>')}</div>
    </div>
    <div class="card mt"><h3>Ultimi movimenti <a href="#/movimenti">Tutti →</a></h3>${recent.length ? `<div class="rows">${recent.map(txRow).join('')}</div>` : empty('🪙', 'Ancora nessun movimento. Premi <b>+</b> per aggiungere una spesa, oppure importa l’estratto conto.', '<button class="btn primary sm" id="addFirst" type="button">Aggiungi movimento</button> <button class="btn sm" id="impFirst" type="button">Importa CSV/Excel</button>')}</div>`;
  bindMonthNav(root, () => dashboard(root));
  bindTx(root);
  root.querySelector('#addFirst')?.addEventListener('click', () => txForm());
  root.querySelector('#impFirst')?.addEventListener('click', importWizard);
  incomeExpenseChart(root.querySelector('#chIE'), months.map(m => monthLabel(m, true)), ms.map(x => x.income), ms.map(x => x.expense));
}

function budgetBars(cats, s) {
  return `<div class="hbars">${cats.map(c => {
    const v = s.byCat[c.id] || 0, b = +c.budget, r = v / b;
    return `<div class="hbar"><span class="ic">${c.icon}</span><div class="nm"><span>${esc(c.name)}</span><span class="faint small">${money0(v)} / ${money0(b)}</span></div><span class="amt ${r >= 1 ? '' : 'muted'}" style="${r >= 1 ? 'color:var(--danger)' : ''}">${pct(r)}</span><div class="track"><div class="fill ${r >= 1 ? 'danger' : r >= 0.8 ? 'warn' : ''}" style="width:${Math.min(100, r * 100)}%"></div></div></div>`;
  }).join('')}</div>`;
}

// ============ MOVIMENTI ============
function movimenti(root) {
  const f = ui.txFilter;
  let txs = list('transactions');
  if (f.period === 'month') txs = txs.filter(t => t.date.startsWith(ui.month));
  if (f.type) txs = txs.filter(t => t.type === f.type);
  if (f.cat) txs = txs.filter(t => t.categoryId === f.cat);
  if (f.acc) txs = txs.filter(t => t.accountId === f.acc || t.toAccountId === f.acc);
  if (f.q) { const q = f.q.toLowerCase(); txs = txs.filter(t => `${t.description} ${t.note} ${catName(t.categoryId)}`.toLowerCase().includes(q) || String(t.amount).includes(q)); }
  txs.sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt - a.updatedAt));
  const inc = sum(txs.filter(t => t.type === 'income').map(t => +t.amount));
  const exp = sum(txs.filter(t => t.type === 'expense' && !isNoSpend(t.categoryId)).map(t => +t.amount));
  const limit = ui.txLimit || 300;
  const groups = {};
  for (const t of txs.slice(0, limit)) (groups[t.date] ||= []).push(t);

  root.innerHTML = `
    <div class="page-head"><div><h1>Movimenti</h1><div class="sub">${txs.length} movimenti · <span class="pos">+${money0(inc)}</span> · −${money0(exp)}</div></div>
      <div class="actions">${f.period === 'month' ? monthNav() : ''}<button class="btn" id="imp" type="button">⬆️ Importa</button><button class="btn primary" id="add" type="button">+ Nuovo</button></div></div>
    <div class="filters">
      <input class="input" id="fq" type="search" placeholder="🔎 Cerca…" value="${esc(f.q)}">
      <select class="input" id="fperiod"><option value="month" ${f.period === 'month' ? 'selected' : ''}>Per mese</option><option value="all" ${f.period === 'all' ? 'selected' : ''}>Tutto il periodo</option></select>
      <select class="input" id="ftype"><option value="">Tutti i tipi</option><option value="expense" ${f.type === 'expense' ? 'selected' : ''}>Uscite</option><option value="income" ${f.type === 'income' ? 'selected' : ''}>Entrate</option><option value="transfer" ${f.type === 'transfer' ? 'selected' : ''}>Trasferimenti</option></select>
      <select class="input" id="fcat"><option value="">Tutte le categorie</option>${list('categories').map(c => `<option value="${c.id}" ${c.id === f.cat ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select>
      ${list('accounts').length > 1 ? `<select class="input" id="facc"><option value="">Tutti i conti</option>${accOptions(f.acc)}</select>` : ''}
    </div>
    ${txs.length ? Object.entries(groups).map(([d, arr]) => {
      const net = sum(arr.map(t => t.type === 'income' ? +t.amount : t.type === 'expense' ? -t.amount : 0));
      return `<div class="tx-group"><div class="tx-day"><span>${dayLabel(d)}</span><span class="num">${net ? (net > 0 ? '+' : '−') + money(Math.abs(net)) : ''}</span></div><div class="rows">${arr.map(txRow).join('')}</div></div>`;
    }).join('') + (txs.length > limit ? `<div class="mt" style="text-align:center"><button class="btn" id="more" type="button">Mostra altri</button></div>` : '')
      : `<div class="card">${empty('🔍', 'Nessun movimento trovato', '<button class="btn primary sm" id="add2" type="button">Aggiungi movimento</button>')}</div>`}`;
  bindMonthNav(root, () => movimenti(root));
  bindTx(root);
  const rr = () => movimenti(root);
  const q = root.querySelector('#fq');
  q.oninput = () => { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rr(); const n = root.querySelector('#fq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  root.querySelector('#fperiod').onchange = e => { f.period = e.target.value; rr(); };
  root.querySelector('#ftype').onchange = e => { f.type = e.target.value; rr(); };
  root.querySelector('#fcat').onchange = e => { f.cat = e.target.value; rr(); };
  root.querySelector('#facc')?.addEventListener('change', e => { f.acc = e.target.value; rr(); });
  root.querySelector('#add').onclick = () => txForm();
  root.querySelector('#add2')?.addEventListener('click', () => txForm());
  root.querySelector('#imp').onclick = importWizard;
  root.querySelector('#more')?.addEventListener('click', () => { ui.txLimit = limit + 300; rr(); });
}

// ============ BUDGET ============
function budget(root) {
  const ym = ui.month, s = monthStats(ym);
  const cats = list('categories').filter(c => c.type === 'expense' && !c.noSpend);
  const totB = sum(cats.map(c => +c.budget || 0));
  const spentB = sum(cats.filter(c => +c.budget > 0).map(c => s.byCat[c.id] || 0));
  const avg = id => { const arr = [1, 2, 3].map(i => monthStats(addMonths(ym, -i)).byCat[id] || 0); return sum(arr) / 3; };
  const isCur = ym === curMonth();
  const frac = isCur ? +todayISO().slice(8, 10) / daysInMonth(ym) : 1;
  cats.sort((a, b) => (+b.budget > 0) - (+a.budget > 0) || (s.byCat[b.id] || 0) - (s.byCat[a.id] || 0));

  root.innerHTML = `
    <div class="page-head"><div><h1>Budget mensili</h1><div class="sub">Imposta un tetto di spesa per categoria: l’app ti avvisa quando ti avvicini</div></div>${monthNav()}</div>
    <div class="grid g-3">
      <div class="card stat"><div class="label">Budget totale</div><div class="value">${money0(totB)}</div></div>
      <div class="card stat"><div class="label">Speso (categorie con budget)</div><div class="value">${money0(spentB)}</div><div class="delta">${totB ? pct(spentB / totB) + ' del budget' : ''}</div></div>
      <div class="card stat"><div class="label">Ancora disponibile</div><div class="value ${totB - spentB >= 0 ? 'pos' : ''}" style="${totB - spentB < 0 ? 'color:var(--danger)' : ''}">${money0(totB - spentB)}</div><div class="delta">${isCur && totB ? `${daysInMonth(ym) - +todayISO().slice(8, 10)} giorni alla fine del mese` : ''}</div></div>
    </div>
    <div class="card mt">
      <h3><span>Categorie</span><button class="btn sm" id="suggest" type="button">✨ Suggerisci dalla media</button></h3>
      <div class="hbars">${cats.map(c => {
        const v = s.byCat[c.id] || 0, b = +c.budget || 0, r = b ? v / b : 0, a = avg(c.id);
        const proj = isCur && frac > 0.2 ? v / frac : null;
        return `<div class="hbar" style="grid-template-columns:28px 1fr 120px">
          <span class="ic">${c.icon}</span>
          <div class="nm"><span>${esc(c.name)}</span><span class="faint small">${money0(v)}${b ? ` di ${money0(b)}` : ''}${a ? ` · media ${money0(a)}` : ''}${proj && b && proj > b ? ` · <span style="color:var(--warn)">proiezione ${money0(proj)}</span>` : ''}</span></div>
          <input class="input" style="min-height:34px;padding:6px 10px;text-align:right" inputmode="decimal" data-b="${c.id}" value="${b || ''}" placeholder="Budget €" aria-label="Budget ${esc(c.name)}">
          <div class="track" style="grid-column:2/4">${b ? `<div class="fill ${r >= 1 ? 'danger' : r >= 0.8 ? 'warn' : ''}" style="width:${Math.min(100, r * 100)}%"></div>` : ''}</div>
        </div>`;
      }).join('')}</div>
    </div>`;
  bindMonthNav(root, () => budget(root));
  root.querySelectorAll('[data-b]').forEach(inp => inp.onchange = () => {
    const c = get('categories', inp.dataset.b);
    const v = Math.max(0, Math.round(+inp.value.replace(',', '.') || 0));
    upsert('categories', { ...c, budget: v });
    toast(v ? `Budget ${c.name}: ${money0(v)}` : `Budget ${c.name} rimosso`);
  });
  root.querySelector('#suggest').onclick = async () => {
    const todo = cats.filter(c => !(+c.budget > 0) && avg(c.id) > 0);
    if (!todo.length) { toast('Nessuna categoria senza budget con spese negli ultimi 3 mesi'); return; }
    if (!await confirmDlg(`Imposto un budget per ${todo.length} categorie usando la media degli ultimi 3 mesi (arrotondata ai 10 € superiori)?`, { ok: 'Imposta' })) return;
    for (const c of todo) upsert('categories', { ...c, budget: Math.ceil(avg(c.id) / 10) * 10 }, { silent: true });
    commit(); toast('Budget impostati');
  };
}

// ============ ABBONAMENTI ============
function abbonamenti(root) {
  const subs = list('subscriptions').sort((a, b) => (b.active !== false) - (a.active !== false) || a.nextDate.localeCompare(b.nextDate));
  const active = subs.filter(s => s.active !== false);
  const m = subsMonthly();
  const inc = monthStats(addMonths(curMonth(), -1)).income || monthStats(curMonth()).income;
  root.innerHTML = `
    <div class="page-head"><div><h1>Abbonamenti</h1><div class="sub">Spese ricorrenti, rinnovi e costo reale nel tempo</div></div>
      <div class="actions"><button class="btn" id="detect" type="button">🔍 Rileva dallo storico</button><button class="btn primary" id="add" type="button">+ Nuovo</button></div></div>
    <div class="grid g-3">
      <div class="card stat"><div class="label">Costo mensile</div><div class="value">${money(m)}</div><div class="delta">${inc ? `${pct(m / inc, 1)} delle entrate` : '&nbsp;'}</div></div>
      <div class="card stat"><div class="label">Costo annuale</div><div class="value">${money0(m * 12)}</div><div class="delta">In 5 anni: ${money0(m * 60)}</div></div>
      <div class="card stat"><div class="label">Attivi</div><div class="value">${active.length}</div><div class="delta">${subs.length - active.length ? `${subs.length - active.length} disattivati` : '&nbsp;'}</div></div>
    </div>
    <div class="mt">${subs.length ? `<div class="rows">${subs.map(s => {
      const dd = daysBetween(todayISO(), s.nextDate);
      const off = s.active === false;
      return `<button class="row" type="button" data-sub="${s.id}" style="${off ? 'opacity:.55' : ''}"><span class="ic">${catIcon(s.categoryId)}</span><span class="body"><div class="t1">${esc(s.name)}</div><div class="t2">${FREQ[s.frequency]?.label} · ${off ? 'disattivato' : `rinnovo ${dd < 0 ? 'scaduto' : dd === 0 ? 'oggi' : dd === 1 ? 'domani' : `tra ${dd} giorni`} (${shortDate(s.nextDate)})`}${s.autoPost ? ' · registrazione automatica' : ''}</div></span><span class="amt">${money(s.amount)}<small>${s.frequency !== 'monthly' ? `${money(s.amount * FREQ[s.frequency].perMonth)}/mese` : `${money0(s.amount * 12)}/anno`}</small></span></button>`;
    }).join('')}</div>` : `<div class="card">${empty('🔁', 'Nessun abbonamento. Aggiungili a mano o lascia che l’app li trovi nei tuoi movimenti.', '<button class="btn sm" id="detect2" type="button">🔍 Rileva dallo storico</button>')}</div>`}</div>`;
  root.querySelector('#add').onclick = () => subForm();
  root.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => subForm(b.dataset.sub));
  const det = () => {
    const found = detectRecurring();
    openModal('Abbonamenti rilevati', found.length ? `<p class="small muted">Spese con importo simile ripetute in almeno 3 mesi diversi.</p><div class="rows">${found.map((f, i) => `<div class="row" style="cursor:default"><span class="ic">${catIcon(f.categoryId)}</span><span class="body"><div class="t1">${esc(f.name)}</div><div class="t2">${f.months} mesi · ultima ${shortDate(f.lastDate)}</div></span><span class="amt">${money(f.amount)}</span><button class="btn sm" data-f="${i}" type="button">Aggiungi</button></div>`).join('')}</div>`
      : empty('🔍', 'Nessuna spesa ricorrente trovata (servono almeno 3 mesi di movimenti).'), {
      onMount(b) {
        b.querySelectorAll('[data-f]').forEach(btn => btn.onclick = () => {
          const f = found[+btn.dataset.f];
          closeModal();
          const next = (() => { const d = new Date(f.lastDate + 'T12:00:00'); d.setMonth(d.getMonth() + 1); return toISO(d); })();
          subForm(null, { name: f.name, amount: f.amount, categoryId: f.categoryId || 'cat_abbonamenti', accountId: f.accountId, nextDate: next, autoPost: false });
        });
      },
    });
  };
  root.querySelector('#detect').onclick = det;
  root.querySelector('#detect2')?.addEventListener('click', det);
}

// ============ INVESTIMENTI ============
function investimenti(root) {
  const inv = list('investments').sort((a, b) => b.quantity * b.currentPrice - a.quantity * a.currentPrice);
  const { value, cost } = investmentsValue();
  const pl = value - cost;
  const byType = {};
  for (const i of inv) byType[i.kind] = (byType[i.kind] || 0) + i.quantity * i.currentPrice;
  const investedYear = sum(list('transactions').filter(t => t.type === 'expense' && isNoSpend(t.categoryId) && t.date.startsWith(curMonth().slice(0, 4))).map(t => +t.amount));
  root.innerHTML = `
    <div class="page-head"><div><h1>Investimenti</h1><div class="sub">Portafoglio, allocazione e rendimento</div></div><button class="btn primary" id="add" type="button">+ Nuovo</button></div>
    <div class="grid g-4">
      <div class="card stat hero"><div class="label">Valore attuale</div><div class="value">${money0(value)}</div></div>
      <div class="card stat"><div class="label">Capitale investito</div><div class="value">${money0(cost)}</div></div>
      <div class="card stat"><div class="label">Guadagno / perdita</div><div class="value" style="color:${pl >= 0 ? 'var(--good)' : 'var(--danger)'}">${pl >= 0 ? '+' : '−'}${money0(Math.abs(pl))}</div><div class="delta">${cost ? `${pl >= 0 ? '+' : '−'}${pct(Math.abs(pl / cost), 1)}` : '&nbsp;'}</div></div>
      <div class="card stat"><div class="label">Versato quest’anno</div><div class="value">${money0(investedYear)}</div><div class="delta">Movimenti in “Investimenti e risparmio”</div></div>
    </div>
    <div class="grid g-3 mt">
      <div class="card"><h3>Allocazione</h3>${inv.length ? `<div class="hbars">${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="hbar"><span class="ic">•</span><div class="nm"><span>${esc(k)}</span><span class="faint small">${pct(value ? v / value : 0, 1)}</span></div><span class="amt">${money0(v)}</span><div class="track"><div class="fill" style="width:${value ? (v / value) * 100 : 0}%"></div></div></div>`).join('')}</div>` : empty('📊', 'Nessuna posizione')}</div>
      <div class="card span-2"><h3>Posizioni</h3>${inv.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Titolo</th><th class="r">Q.tà</th><th class="r">Prezzo medio</th><th class="r">Prezzo attuale</th><th class="r">Valore</th><th class="r">G/P</th></tr></thead><tbody>${inv.map(i => {
        const v = i.quantity * i.currentPrice, c = i.quantity * i.avgPrice, g = v - c;
        return `<tr data-inv="${i.id}" style="cursor:pointer"><td><b>${esc(i.name)}</b><div class="faint small">${esc([i.ticker, i.kind].filter(Boolean).join(' · '))}${i.priceDate ? ` · agg. ${shortDate(i.priceDate)}` : ''}</div></td><td class="r">${(+i.quantity).toLocaleString('it-IT', { maximumFractionDigits: 6 })}</td><td class="r">${money(i.avgPrice)}</td><td class="r">${money(i.currentPrice)}</td><td class="r"><b>${money0(v)}</b></td><td class="r" style="color:${g >= 0 ? 'var(--good)' : 'var(--danger)'}">${g >= 0 ? '+' : '−'}${money0(Math.abs(g))}<div class="small">${c ? `${g >= 0 ? '+' : '−'}${pct(Math.abs(g / c), 1)}` : ''}</div></td></tr>`;
      }).join('')}</tbody></table></div><p class="small faint">Tocca una riga per aggiornare il prezzo attuale.</p>` : empty('📈', 'Aggiungi ETF, azioni, crypto, conti deposito…', '<button class="btn primary sm" id="add2" type="button">Aggiungi investimento</button>')}</div>
    </div>`;
  root.querySelector('#add').onclick = () => invForm();
  root.querySelector('#add2')?.addEventListener('click', () => invForm());
  root.querySelectorAll('[data-inv]').forEach(r => r.onclick = () => invForm(r.dataset.inv));
}

// ============ PATRIMONIO ============
function patrimonio(root) {
  const nw = netWorth();
  const bal = balances();
  const accs = list('accounts');
  const assets = list('assets').filter(a => !a.liability), debts = list('assets').filter(a => a.liability);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(curMonth(), i - 11));
  const liq = months.map(m => { const b = balances(`${m}-31`); return round2(sum(accs.map(a => b[a.id] || 0))); });
  const snaps = Object.fromEntries(list('snapshots').map(s => [s.month, s.total]));
  const nwSeries = months.map(m => snaps[m] ?? null);
  root.innerHTML = `
    <div class="page-head"><div><h1>Patrimonio</h1><div class="sub">Tutto ciò che possiedi meno ciò che devi</div></div><div class="actions"><button class="btn" id="addAcc" type="button">+ Conto</button><button class="btn" id="addAsset" type="button">+ Bene</button><button class="btn" id="addDebt" type="button">+ Debito</button></div></div>
    <div class="grid g-3">
      <div class="card stat hero"><div class="label">Patrimonio netto</div><div class="value">${money0(nw.total)}</div></div>
      <div class="card span-2"><div class="grid g-2" style="gap:0 24px">
        <div class="kv"><span>🏦 Conti e liquidità</span><b>${money0(nw.cash)}</b></div>
        <div class="kv"><span>📈 Investimenti</span><b>${money0(nw.inv)}</b></div>
        <div class="kv"><span>🏠 Beni</span><b>${money0(nw.assets)}</b></div>
        <div class="kv"><span>➖ Debiti</span><b>${nw.debts ? '−' : ''}${money0(nw.debts)}</b></div>
      </div></div>
    </div>
    <div class="card mt"><h3>Andamento · ultimi 12 mesi</h3>
      <div class="legend"><span><i style="background:var(--series-1)"></i>Patrimonio netto (registrato ogni mese)</span><span><i style="background:var(--series-3)"></i>Liquidità sui conti</span></div>
      <div class="chart-box"><canvas id="chNW" role="img" aria-label="Andamento di patrimonio netto e liquidità negli ultimi 12 mesi"></canvas></div>
      <p class="small faint" style="margin:8px 0 0">La liquidità è ricostruita dai movimenti; il patrimonio netto viene registrato automaticamente ogni mese da quando usi l’app.</p></div>
    <div class="grid g-2 mt">
      <div class="card"><h3>Conti</h3><div class="rows">${accs.map(a => `<button class="row" type="button" data-acc="${a.id}"><span class="ic">${a.icon || '🏦'}</span><span class="body"><div class="t1">${esc(a.name)}</div><div class="t2">${ACC_TYPES[a.type]?.[0] || ''}</div></span><span class="amt" style="${(bal[a.id] || 0) < 0 ? 'color:var(--danger)' : ''}">${money(bal[a.id] || 0)}</span></button>`).join('')}</div></div>
      <div class="card"><h3>Beni e debiti</h3>${assets.length + debts.length ? `<div class="rows">${[...assets, ...debts].map(a => `<button class="row" type="button" data-asset="${a.id}"><span class="ic">${a.liability ? '➖' : '🏠'}</span><span class="body"><div class="t1">${esc(a.name)}</div><div class="t2">${esc(a.kind)}${a.valueDate ? ` · agg. ${shortDate(a.valueDate)}` : ''}</div></span><span class="amt">${a.liability ? '−' : ''}${money0(a.value)}</span></button>`).join('')}</div>` : empty('🏠', 'Aggiungi casa, auto, mutui o prestiti per avere il quadro completo')}</div>
    </div>`;
  root.querySelector('#addAcc').onclick = () => accountForm();
  root.querySelector('#addAsset').onclick = () => assetForm(null, false);
  root.querySelector('#addDebt').onclick = () => assetForm(null, true);
  root.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => accountForm(b.dataset.acc));
  root.querySelectorAll('[data-asset]').forEach(b => b.onclick = () => assetForm(b.dataset.asset));
  lineChart(root.querySelector('#chNW'), months.map(m => monthLabel(m, true)), [{ label: 'Patrimonio netto', data: nwSeries, slot: 0 }, { label: 'Liquidità', data: liq, slot: 2 }]);
}

// ============ ANALISI ============
const aiCache = {};
function analisi(root) {
  const ym = ui.month;
  const { insights, saving, stats } = analyze(ym);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5));
  const ms = months.map(monthStats);
  const totals = {};
  for (const m of ms) for (const [k, v] of Object.entries(m.byCat)) totals[k] = (totals[k] || 0) + v;
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
  const merchants = topMerchants(ym, 8);
  const ai = getAiCfg();
  const aiReady = !!(ai.key || (ai.provider === 'openai' && ai.baseUrl));
  root.innerHTML = `
    <div class="page-head"><div><h1>Analisi</h1><div class="sub">Dove spendi troppo e come migliorare</div></div>${monthNav()}</div>
    <div class="grid g-3">
      <div class="card stat"><div class="label">Segnalazioni</div><div class="value">${insights.filter(i => i.level === 'danger' || i.level === 'warn').length}</div><div class="delta">${insights.length} osservazioni in totale</div></div>
      <div class="card stat"><div class="label">Risparmio potenziale stimato</div><div class="value pos">${money0(saving)}<span class="small muted">/mese</span></div><div class="delta">≈ ${money0(saving * 12)} l’anno</div></div>
      <div class="card stat"><div class="label">Tasso di risparmio</div><div class="value">${stats.rate == null ? '—' : pct(stats.rate)}</div><div class="delta">Obiettivo consigliato: 20%</div></div>
    </div>
    <div class="grid g-3 mt">
      <div class="card span-2"><h3>Cosa ho notato</h3>${insights.map(insightHtml).join('')}</div>
      <div class="stack">
        <div class="card"><h3>Dove vanno i soldi</h3>${merchants.length ? merchants.map(m => `<div class="kv"><span>${esc(m.name)} <span class="faint small">× ${m.count}</span></span><b>${money0(m.total)}</b></div>`).join('') : empty('🏪', 'Nessuna spesa')}</div>
      </div>
    </div>
    <div class="card mt"><h3>Andamento delle categorie principali · 6 mesi</h3>
      <div class="legend">${top.map((id, i) => `<span><i style="background:var(--series-${i + 1})"></i>${esc(catName(id))}</span>`).join('')}</div>
      <div class="chart-box"><canvas id="chCat" role="img" aria-label="Spesa mensile delle 4 categorie principali negli ultimi 6 mesi"></canvas></div></div>
    <div class="card mt"><h3>✨ Analisi con AI</h3>
      ${aiReady ? `
        <p class="small muted" style="margin-top:0">Invio all’AI solo dati aggregati (totali per categoria, medie, abbonamenti${'' }), mai i singoli movimenti.</p>
        <div class="field"><input class="input" id="aiQ" placeholder="Domanda facoltativa, es. “Come posso risparmiare 200 € al mese?”"></div>
        <label class="check"><input type="checkbox" id="aiM" checked> Includi i nomi degli esercenti principali</label>
        <button class="btn primary" id="aiGo" type="button">Analizza ${monthLabel(ym).toLowerCase()}</button>
        <div class="ai-out mt" id="aiOut">${aiCache[ym] ? miniMarkdown(aiCache[ym]) : ''}</div>`
      : `<div class="notice">L’analisi locale qui sopra è sempre attiva e gratuita. Per un commento più approfondito puoi collegare un modello AI gratuito (es. <b>Google Gemini</b> da Google AI Studio o <b>Groq</b>) in <a href="#/impostazioni">Impostazioni → Analisi AI</a>.</div>`}
    </div>`;
  bindMonthNav(root, () => analisi(root));
  lineChart(root.querySelector('#chCat'), months.map(m => monthLabel(m, true)), top.map((id, i) => ({ label: catName(id), data: ms.map(m => round2(m.byCat[id] || 0)), slot: i })));
  root.querySelector('#aiGo')?.addEventListener('click', async e => {
    const btn = e.currentTarget, out = root.querySelector('#aiOut');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Analizzo…';
    try {
      const txt = await askAI(ym, { includeMerchants: root.querySelector('#aiM').checked, question: root.querySelector('#aiQ').value.trim() });
      aiCache[ym] = txt; out.innerHTML = miniMarkdown(txt);
    } catch (err) { out.innerHTML = `<div class="notice warn">${esc(err.message)}</div>`; }
    btn.disabled = false; btn.textContent = `Analizza di nuovo`;
  });
}

// ============ IMPOSTAZIONI ============
function impostazioni(root) {
  const ai = getAiCfg();
  const theme = localStorage.getItem('gruzzolo:theme') || 'auto';
  const cats = list('categories');
  root.innerHTML = `
    <div class="page-head"><div><h1>Impostazioni</h1><div class="sub">Account, AI, categorie e dati</div></div></div>
    <div class="grid g-2">
      <div class="card" id="accCard">
        <h3>👤 Account</h3>
        ${accountHtml()}
        <p class="small" id="sStatus">${syncLine()}</p>
        <div class="actions"><button class="btn" id="sNow" type="button">🔄 Sincronizza ora</button><button class="btn" id="sPin" type="button">🔑 Cambia PIN</button><button class="btn" id="sOut" type="button">Esci</button></div>
        <div class="notice small mt">🔒 I dati sono cifrati sul dispositivo (AES-256) con il tuo PIN prima di essere salvati nel cloud: chi gestisce l’app non può leggerli. Se dimentichi il PIN, i dati nel cloud non sono recuperabili.</div>
        <details class="small"><summary class="muted" style="cursor:pointer">Zona pericolosa</summary><p class="muted">Elimina definitivamente l’account e tutti i dati salvati nel cloud.</p><button class="btn sm danger" id="sDel" type="button">Elimina account</button></details>
      </div>

      <div class="stack">
        <div class="card">
          <h3>✨ Analisi AI (facoltativa)</h3>
          <div class="field"><label for="aProv">Servizio</label><select class="input" id="aProv"><option value="gemini" ${ai.provider === 'gemini' ? 'selected' : ''}>Google Gemini (piano gratuito di AI Studio)</option><option value="openai" ${ai.provider === 'openai' ? 'selected' : ''}>Compatibile OpenAI (Groq, OpenRouter, Ollama…)</option></select></div>
          <div class="field" id="aBaseF"><label for="aBase">URL base API</label><input class="input" id="aBase" value="${esc(ai.baseUrl || 'https://api.groq.com/openai/v1')}" spellcheck="false"><span class="hint">Groq: https://api.groq.com/openai/v1 · OpenRouter: https://openrouter.ai/api/v1 · Ollama locale: http://localhost:11434/v1</span></div>
          <div class="row2">
            <div class="field"><label for="aKey">API key</label><input class="input" id="aKey" type="password" value="${esc(ai.key || '')}" autocomplete="off"></div>
            <div class="field"><label for="aModel">Modello</label><input class="input" id="aModel" value="${esc(ai.model || '')}" placeholder="gemini-2.5-flash" spellcheck="false"></div>
          </div>
          <p class="hint small muted" style="margin-top:-4px">Chiave gratuita Gemini: aistudio.google.com → “Get API key”. La chiave resta solo su questo dispositivo e non viene sincronizzata.</p>
          <button class="btn" id="aSave" type="button">Salva</button>
        </div>
        <div class="card">
          <h3>🎨 Aspetto</h3>
          <div class="row2">
            <div class="field"><label for="pTheme">Tema</label><select class="input" id="pTheme"><option value="auto" ${theme === 'auto' ? 'selected' : ''}>Automatico</option><option value="light" ${theme === 'light' ? 'selected' : ''}>Chiaro</option><option value="dark" ${theme === 'dark' ? 'selected' : ''}>Scuro</option></select></div>
            <div class="field"><label for="pCur">Valuta</label><select class="input" id="pCur">${['EUR', 'USD', 'GBP', 'CHF'].map(x => `<option ${state.prefs.currency === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          </div>
        </div>
        <div class="card">
          <h3>💾 Dati</h3>
          <div class="actions"><button class="btn" id="dImp" type="button">⬆️ Importa estratto conto (CSV/Excel)</button></div>
          <div class="actions mt"><button class="btn sm" id="dExp" type="button">Esporta backup JSON</button><button class="btn sm" id="dCsv" type="button">Esporta movimenti CSV</button><label class="btn sm">Ripristina backup<input type="file" id="dRest" accept=".json" hidden></label></div>
          <div class="actions mt"><button class="btn sm danger" id="dWipe" type="button">Elimina tutti i dati</button></div>
          <p class="small faint" style="margin-bottom:0">${list('transactions').length} movimenti · ${Object.keys(state.rules).length} regole di categorizzazione apprese</p>
        </div>
      </div>
    </div>
    <div class="card mt"><h3><span>🏷️ Categorie</span><button class="btn sm" id="cAdd" type="button">+ Nuova</button></h3>
      <div class="grid g-2" style="gap:0 24px">${['expense', 'income'].map(tp => `<div><div class="tx-day"><span>${tp === 'expense' ? 'Uscite' : 'Entrate'}</span></div><div class="rows">${cats.filter(x => x.type === tp).map(x => `<button class="row" type="button" data-cat="${x.id}"><span class="ic">${x.icon}</span><span class="body"><div class="t1">${esc(x.name)}</div><div class="t2">${x.noSpend ? 'Non conteggiata come spesa · ' : x.group === 'need' ? 'Necessità · ' : x.group === 'want' ? 'Desideri · ' : ''}${(x.keywords || []).length} parole chiave</div></span></button>`).join('')}</div></div>`).join('')}</div>
    </div>
    <p class="small faint mt" style="text-align:center">Gruzzolo · i tuoi dati restano sul dispositivo e, se attivi la sincronizzazione, sul tuo repository GitHub cifrati end-to-end.</p>`;

  const $ = s => root.querySelector(s);
  $('#sNow').onclick = () => cloud.syncNow();
  $('#sOut').onclick = async () => { if (await confirmDlg('Uscire dall’account? Su questo dispositivo non resterà nessuna copia dei dati: li ritroverai al prossimo accesso.', { ok: 'Esci' })) { const { doLogout } = await import('./app.js'); doLogout(); } };
  $('#sPin').onclick = () => changePinForm();
  $('#sDel').onclick = async () => {
    if (!await confirmDlg('Eliminare <b>definitivamente</b> il tuo account e tutti i dati nel cloud? Esporta prima un backup se vuoi conservarli.', { ok: 'Elimina account', danger: true })) return;
    try { await cloud.deleteAccount(); clearLocal(); toast('Account eliminato'); }
    catch (e) { toast(cloud.authError(e), 'error'); }
  };
  const provVis = () => { $('#aBaseF').hidden = $('#aProv').value !== 'openai'; };
  provVis();
  $('#aProv').onchange = () => { provVis(); $('#aModel').placeholder = $('#aProv').value === 'gemini' ? 'gemini-2.5-flash' : 'llama-3.3-70b-versatile'; };
  $('#aSave').onclick = () => { setAiCfg({ provider: $('#aProv').value, key: $('#aKey').value.trim(), model: $('#aModel').value.trim(), baseUrl: $('#aBase').value.trim() }); toast('Impostazioni AI salvate'); };
  $('#pTheme').onchange = e => { const v = e.target.value; localStorage.setItem('gruzzolo:theme', v); if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v; destroyAll(); };
  $('#pCur').onchange = e => { setCurrency(e.target.value); setPrefs({ currency: e.target.value }); };
  $('#dImp').onclick = importWizard;
  $('#dExp').onclick = () => download(`gruzzolo-backup-${todayISO()}.json`, exportJSON());
  $('#dCsv').onclick = () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Data', 'Tipo', 'Descrizione', 'Categoria', 'Conto', 'Importo', 'Nota'].join(';')];
    for (const t of list('transactions').sort((a, b) => a.date.localeCompare(b.date))) rows.push([t.date, { expense: 'Uscita', income: 'Entrata', transfer: 'Trasferimento' }[t.type], q(t.description), q(t.type === 'transfer' ? '' : catName(t.categoryId)), q(get('accounts', t.accountId)?.name), (t.type === 'expense' ? -t.amount : +t.amount).toFixed(2).replace('.', ','), q(t.note)].join(';'));
    download(`gruzzolo-movimenti-${todayISO()}.csv`, '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8');
  };
  $('#dRest').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { importJSON(await f.text()); toast('Backup ripristinato (unito ai dati esistenti)'); } catch (err) { toast(err.message, 'error'); }
  };
  $('#dWipe').onclick = async () => {
    if (!await confirmDlg('Eliminare <b>tutti</b> i movimenti, abbonamenti, investimenti e beni? Con la sincronizzazione attiva verranno eliminati anche sugli altri dispositivi. Esporta prima un backup se serve.', { ok: 'Elimina tutto', danger: true })) return;
    wipeAll(); toast('Dati eliminati');
  };
  $('#cAdd').onclick = () => categoryForm();
  root.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => categoryForm(b.dataset.cat));
}

function accountHtml() {
  const u = cloud.user;
  if (!u) return '';
  const ids = (u.providerData || []).map(p => p.providerId);
  const prov = ids.includes('google.com') && ids.includes('password') ? 'Google + password (anche per l’app Android)' : ids.includes('google.com') ? 'Google' : 'Email e password';
  return `<div class="auth-user" style="margin:0 0 12px">${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" width="40" height="40" referrerpolicy="no-referrer">` : `<span class="av">${esc((u.displayName || u.email || '?')[0].toUpperCase())}</span>`}<div><b>${esc(u.displayName || u.email)}</b><span>${esc(u.email || '')} · ${prov}</span></div></div>`;
}

function changePinForm() {
  const body = openModal('Cambia PIN di cifratura', `
    <div class="field"><label for="op">PIN attuale</label><input class="input" id="op" type="password" autocomplete="off" autofocus></div>
    <div class="field"><label for="np">Nuovo PIN</label><input class="input" id="np" type="password" autocomplete="new-password"><span class="hint">Almeno 6 caratteri. Gli altri tuoi dispositivi ti chiederanno il nuovo PIN.</span></div>
    <div class="field"><label for="np2">Ripeti nuovo PIN</label><input class="input" id="np2" type="password" autocomplete="new-password"></div>
    <div class="form-foot"><span></span><div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="go" type="button">Cambia PIN</button></div></div>`);
  body.querySelector('#go').onclick = async e => {
    const o = body.querySelector('#op').value, n = body.querySelector('#np').value, n2 = body.querySelector('#np2').value;
    if (n.length < 6) { toast('Il nuovo PIN deve avere almeno 6 caratteri', 'error'); return; }
    if (n !== n2) { toast('I due PIN non coincidono', 'error'); return; }
    e.target.disabled = true;
    try { await cloud.changePass(o, n); closeModal(); toast('PIN aggiornato'); }
    catch (x) { e.target.disabled = false; toast(x.name === 'OperationError' ? 'PIN attuale errato' : (x.message || String(x)), 'error'); }
  };
}

export function syncLine() {
  const s = cloud.status;
  const last = s.last ? `ultima sincronizzazione ${new Date(s.last).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '';
  switch (s.state) {
    case 'off': return '<span class="muted">Non connesso.</span>';
    case 'syncing': return '<span class="spinner"></span> Sincronizzazione in corso…';
    case 'ok': return `✅ Dati sincronizzati su tutti i tuoi dispositivi · ${last}`;
    case 'offline': return `📴 ${esc(s.msg)}`;
    case 'error': return `<span style="color:var(--danger)">❌ ${esc(s.msg)}</span>`;
    default: return `In attesa… ${last}`;
  }
}
