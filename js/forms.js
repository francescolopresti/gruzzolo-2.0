// Moduli di inserimento/modifica
import { state, list, get, upsert, remove, commit, learnRule, catById } from './store.js';
import { esc, todayISO, parseNum, round2, toast, FREQ, money, parseDate } from './util.js';
import { suggestCategory, normalize } from './categorize.js';
import { openModal, closeModal, confirmDlg } from './ui.js';

export function catOptions(type, selected) {
  const cats = list('categories').filter(c => c.type === (type === 'income' ? 'income' : 'expense'));
  return cats.map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('');
}
export function accOptions(selected, exclude) {
  return list('accounts').filter(a => a.id !== exclude).map(a => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${a.icon || '🏦'} ${esc(a.name)}</option>`).join('');
}
const val = (root, sel) => root.querySelector(sel)?.value?.trim() ?? '';

// ---------------- Movimento ----------------
export function txForm(id, preset = {}) {
  const t = id ? get('transactions', id) : null;
  const d = t || { type: 'expense', amount: '', date: todayISO(), description: '', categoryId: '', accountId: localStorage.getItem('gruzzolo:lastAcc') || 'acc_main', toAccountId: '', note: '', ...preset };
  if (!get('accounts', d.accountId)) d.accountId = list('accounts')[0]?.id;
  let type = d.type;
  let catTouched = !!t;
  const descs = [...new Set(list('transactions').sort((a, b) => b.date.localeCompare(a.date)).map(x => x.description).filter(Boolean))].slice(0, 300);

  const html = `
    <div class="seg" id="txType">
      <button type="button" data-v="expense">Uscita</button><button type="button" data-v="income">Entrata</button><button type="button" data-v="transfer">Trasferimento</button>
    </div>
    <div class="field"><input class="input big" id="fAmount" inputmode="decimal" placeholder="0,00" value="${d.amount !== '' ? String(d.amount).replace('.', ',') : ''}" autofocus aria-label="Importo"></div>
    <div class="field"><label for="fDesc">Descrizione</label><input class="input" id="fDesc" list="descList" placeholder="Es. Esselunga, Netflix, Stipendio…" value="${esc(d.description)}" autocomplete="off"><datalist id="descList">${descs.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
    <div class="field" id="catField"><label for="fCat">Categoria <span class="faint" id="autoTag"></span></label><select class="input" id="fCat"></select></div>
    <div class="row2">
      <div class="field"><label for="fDate">Data</label><input class="input" type="date" id="fDate" value="${d.date}"></div>
      <div class="field"><label for="fAcc" id="accLbl">Conto</label><select class="input" id="fAcc">${accOptions(d.accountId)}</select></div>
    </div>
    <div class="field" id="toField"><label for="fTo">Verso il conto</label><select class="input" id="fTo"></select></div>
    <div class="field"><label for="fNote">Nota</label><input class="input" id="fNote" value="${esc(d.note || '')}" placeholder="Opzionale"></div>
    <div class="form-foot">
      ${t ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;

  openModal(t ? 'Modifica movimento' : 'Nuovo movimento', html, {
    onMount(b) {
      const cat = b.querySelector('#fCat'), desc = b.querySelector('#fDesc'), tag = b.querySelector('#autoTag');
      const refreshType = () => {
        b.querySelectorAll('#txType button').forEach(x => x.classList.toggle('on', x.dataset.v === type));
        b.querySelector('#catField').hidden = type === 'transfer';
        b.querySelector('#toField').hidden = type !== 'transfer';
        b.querySelector('#accLbl').textContent = type === 'transfer' ? 'Dal conto' : 'Conto';
        const cur = cat.value || d.categoryId;
        cat.innerHTML = catOptions(type, cur);
        if (!catTouched) autoCat();
        const accSel = b.querySelector('#fAcc').value;
        b.querySelector('#fTo').innerHTML = accOptions(d.toAccountId, accSel);
      };
      const autoCat = () => {
        if (type === 'transfer') return;
        const s = suggestCategory(desc.value, type, list('categories'), state.rules);
        if (s) { cat.value = s; tag.textContent = '· automatica'; }
        else { tag.textContent = ''; cat.value = type === 'income' ? 'cat_altroin' : 'cat_altro'; }
      };
      b.querySelectorAll('#txType button').forEach(x => x.onclick = () => { type = x.dataset.v; refreshType(); });
      desc.addEventListener('input', () => { if (!catTouched) autoCat(); });
      cat.addEventListener('change', () => { catTouched = true; tag.textContent = ''; });
      b.querySelector('#fAcc').addEventListener('change', () => { b.querySelector('#fTo').innerHTML = accOptions(b.querySelector('#fTo').value, b.querySelector('#fAcc').value); });
      refreshType();
      if (!t && !d.categoryId) { cat.value = type === 'income' ? 'cat_altroin' : 'cat_altro'; autoCat(); } else if (d.categoryId) cat.value = d.categoryId;

      const save = () => {
        const amount = round2(Math.abs(parseNum(val(b, '#fAmount'))));
        if (!amount) { toast('Inserisci un importo', 'error'); b.querySelector('#fAmount').focus(); return; }
        const o = { id: t?.id, type, amount, date: val(b, '#fDate') || todayISO(), description: val(b, '#fDesc'), accountId: val(b, '#fAcc'), note: val(b, '#fNote') };
        if (type === 'transfer') {
          o.toAccountId = val(b, '#fTo'); o.categoryId = '';
          if (!o.toAccountId || o.toAccountId === o.accountId) { toast('Scegli un conto di destinazione diverso', 'error'); return; }
        } else {
          o.categoryId = cat.value; o.toAccountId = '';
          if (o.description && catTouched) learnRule(o.description, o.categoryId);
        }
        if (t?.subscriptionId) o.subscriptionId = t.subscriptionId;
        localStorage.setItem('gruzzolo:lastAcc', o.accountId);
        upsert('transactions', o);
        closeModal();
        toast(t ? 'Movimento aggiornato' : 'Movimento salvato');
      };
      b.querySelector('#save').onclick = save;
      b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(); } });
      b.querySelector('#del')?.addEventListener('click', async () => {
        if (await confirmDlg('Eliminare questo movimento?', { ok: 'Elimina', danger: true })) { remove('transactions', t.id); toast('Movimento eliminato'); }
      });
    },
  });
}

// ---------------- Abbonamento ----------------
export function subForm(id, preset = {}) {
  const s = id ? get('subscriptions', id) : null;
  const d = s || { name: '', amount: '', frequency: 'monthly', nextDate: todayISO(), categoryId: 'cat_abbonamenti', accountId: 'acc_main', autoPost: true, active: true, note: '', ...preset };
  const html = `
    <div class="field"><label for="sName">Nome</label><input class="input" id="sName" value="${esc(d.name)}" placeholder="Es. Netflix, Palestra, Assicurazione" autofocus></div>
    <div class="row2">
      <div class="field"><label for="sAmt">Importo</label><input class="input" id="sAmt" inputmode="decimal" value="${d.amount !== '' ? String(d.amount).replace('.', ',') : ''}" placeholder="0,00"></div>
      <div class="field"><label for="sFreq">Frequenza</label><select class="input" id="sFreq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${k === d.frequency ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
    </div>
    <div class="row2">
      <div class="field"><label for="sNext">Prossimo rinnovo</label><input class="input" type="date" id="sNext" value="${d.nextDate}"></div>
      <div class="field"><label for="sAcc">Addebitato su</label><select class="input" id="sAcc">${accOptions(d.accountId)}</select></div>
    </div>
    <div class="field"><label for="sCat">Categoria</label><select class="input" id="sCat">${catOptions('expense', d.categoryId)}</select></div>
    <label class="check"><input type="checkbox" id="sAuto" ${d.autoPost ? 'checked' : ''}> Registra automaticamente la spesa a ogni rinnovo</label>
    <label class="check"><input type="checkbox" id="sActive" ${d.active !== false ? 'checked' : ''}> Attivo</label>
    <div class="field"><label for="sNote">Nota</label><input class="input" id="sNote" value="${esc(d.note || '')}" placeholder="Es. disdetta entro il 15"></div>
    <div class="form-foot">
      ${s ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;
  openModal(s ? 'Modifica abbonamento' : 'Nuovo abbonamento', html, {
    onMount(b) {
      b.querySelector('#save').onclick = () => {
        const amount = round2(Math.abs(parseNum(val(b, '#sAmt'))));
        const name = val(b, '#sName');
        if (!name || !amount) { toast('Nome e importo sono obbligatori', 'error'); return; }
        const nextDate = val(b, '#sNext') || todayISO();
        upsert('subscriptions', { id: s?.id, name, amount, frequency: val(b, '#sFreq'), nextDate, anchorDay: +nextDate.slice(8, 10), accountId: val(b, '#sAcc'), categoryId: val(b, '#sCat'), autoPost: b.querySelector('#sAuto').checked, active: b.querySelector('#sActive').checked, note: val(b, '#sNote') });
        learnRule(name, val(b, '#sCat'));
        closeModal(); toast('Abbonamento salvato');
      };
      b.querySelector('#del')?.addEventListener('click', async () => {
        if (await confirmDlg(`Eliminare “${esc(s.name)}”? I movimenti già registrati restano.`, { ok: 'Elimina', danger: true })) { remove('subscriptions', s.id); toast('Abbonamento eliminato'); }
      });
    },
  });
}

// ---------------- Investimento ----------------
export const INV_TYPES = ['ETF', 'Azioni', 'Obbligazioni', 'Fondi', 'Crypto', 'Conto deposito', 'Fondo pensione', 'Oro e materie prime', 'Altro'];
export function invForm(id) {
  const x = id ? get('investments', id) : null;
  const d = x || { name: '', ticker: '', kind: 'ETF', quantity: '', avgPrice: '', currentPrice: '', note: '' };
  const n = v => (v === '' || v == null ? '' : String(v).replace('.', ','));
  const html = `
    <div class="field"><label for="iName">Nome</label><input class="input" id="iName" value="${esc(d.name)}" placeholder="Es. Vanguard FTSE All-World" autofocus></div>
    <div class="row2">
      <div class="field"><label for="iTicker">Ticker / ISIN</label><input class="input" id="iTicker" value="${esc(d.ticker)}" placeholder="VWCE"></div>
      <div class="field"><label for="iKind">Tipo</label><select class="input" id="iKind">${INV_TYPES.map(k => `<option ${k === d.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
    </div>
    <div class="row3">
      <div class="field"><label for="iQty">Quantità</label><input class="input" id="iQty" inputmode="decimal" value="${n(d.quantity)}" placeholder="10"></div>
      <div class="field"><label for="iAvg">Prezzo medio</label><input class="input" id="iAvg" inputmode="decimal" value="${n(d.avgPrice)}" placeholder="100,00"></div>
      <div class="field"><label for="iCur">Prezzo attuale</label><input class="input" id="iCur" inputmode="decimal" value="${n(d.currentPrice)}" placeholder="110,00"></div>
    </div>
    <p class="hint small muted" style="margin-top:-6px">Per conti deposito o fondi pensione usa quantità 1 e indica il valore come prezzo.</p>
    <div class="field"><label for="iNote">Nota</label><input class="input" id="iNote" value="${esc(d.note || '')}" placeholder="Es. broker, PAC mensile…"></div>
    <div class="form-foot">
      ${x ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;
  openModal(x ? 'Modifica investimento' : 'Nuovo investimento', html, {
    onMount(b) {
      b.querySelector('#save').onclick = () => {
        const name = val(b, '#iName');
        const quantity = parseNum(val(b, '#iQty')), avgPrice = parseNum(val(b, '#iAvg'));
        let currentPrice = parseNum(val(b, '#iCur'));
        if (!name || !(quantity > 0)) { toast('Nome e quantità sono obbligatori', 'error'); return; }
        if (isNaN(currentPrice)) currentPrice = avgPrice || 0;
        upsert('investments', { id: x?.id, name, ticker: val(b, '#iTicker'), kind: val(b, '#iKind'), quantity, avgPrice: isNaN(avgPrice) ? 0 : avgPrice, currentPrice, priceDate: todayISO(), note: val(b, '#iNote') });
        closeModal(); toast('Investimento salvato');
      };
      b.querySelector('#del')?.addEventListener('click', async () => {
        if (await confirmDlg(`Eliminare “${esc(x.name)}”?`, { ok: 'Elimina', danger: true })) { remove('investments', x.id); toast('Eliminato'); }
      });
    },
  });
}

// ---------------- Conto ----------------
export const ACC_TYPES = { bank: ['Conto corrente', '🏦'], card: ['Carta prepagata', '💳'], cash: ['Contanti', '💶'], savings: ['Conto risparmio', '🐷'], wallet: ['Wallet digitale', '📱'], other: ['Altro', '👛'] };
export function accountForm(id) {
  const a = id ? get('accounts', id) : null;
  const d = a || { name: '', type: 'bank', initialBalance: 0, note: '' };
  const html = `
    <div class="field"><label for="aName">Nome</label><input class="input" id="aName" value="${esc(d.name)}" placeholder="Es. Intesa, Revolut, Contanti" autofocus></div>
    <div class="row2">
      <div class="field"><label for="aType">Tipo</label><select class="input" id="aType">${Object.entries(ACC_TYPES).map(([k, v]) => `<option value="${k}" ${k === d.type ? 'selected' : ''}>${v[1]} ${v[0]}</option>`).join('')}</select></div>
      <div class="field"><label for="aInit">Saldo iniziale</label><input class="input" id="aInit" inputmode="decimal" value="${String(d.initialBalance || 0).replace('.', ',')}"></div>
    </div>
    <p class="hint small muted" style="margin-top:-6px">Il saldo attuale = saldo iniziale + entrate − uscite ± trasferimenti. Per allinearlo al saldo reale, modifica il saldo iniziale.</p>
    <div class="form-foot">
      ${a && a.id !== 'acc_main' ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;
  openModal(a ? 'Modifica conto' : 'Nuovo conto', html, {
    onMount(b) {
      b.querySelector('#save').onclick = () => {
        const name = val(b, '#aName'); if (!name) { toast('Inserisci un nome', 'error'); return; }
        const type = val(b, '#aType');
        const init = parseNum(val(b, '#aInit'));
        upsert('accounts', { id: a?.id, name, type, icon: ACC_TYPES[type][1], initialBalance: isNaN(init) ? 0 : round2(init) });
        closeModal(); toast('Conto salvato');
      };
      b.querySelector('#del')?.addEventListener('click', async () => {
        const used = list('transactions').some(t => t.accountId === a.id || t.toAccountId === a.id) || list('subscriptions').some(s => s.accountId === a.id);
        if (used) { toast('Il conto ha movimenti o abbonamenti collegati: spostali prima', 'error'); return; }
        if (await confirmDlg(`Eliminare il conto “${esc(a.name)}”?`, { ok: 'Elimina', danger: true })) { remove('accounts', a.id); toast('Conto eliminato'); }
      });
    },
  });
}

// ---------------- Bene / debito ----------------
export const ASSET_KINDS = { Immobile: false, Veicolo: false, 'Oggetti di valore': false, 'Credito verso terzi': false, 'Altro bene': false, Mutuo: true, Prestito: true, 'Carta di credito (saldo)': true, 'Altro debito': true };
export function assetForm(id, liability = false) {
  const x = id ? get('assets', id) : null;
  const d = x || { name: '', kind: liability ? 'Mutuo' : 'Immobile', value: '', liability };
  const html = `
    <div class="field"><label for="xName">Nome</label><input class="input" id="xName" value="${esc(d.name)}" placeholder="${liability ? 'Es. Mutuo casa' : 'Es. Appartamento, Auto'}" autofocus></div>
    <div class="row2">
      <div class="field"><label for="xKind">Tipo</label><select class="input" id="xKind">${Object.entries(ASSET_KINDS).map(([k, l]) => `<option value="${k}" data-l="${l ? 1 : 0}" ${k === d.kind ? 'selected' : ''}>${l ? '➖' : '➕'} ${k}</option>`).join('')}</select></div>
      <div class="field"><label for="xVal" id="xValLbl">${d.liability ? 'Debito residuo' : 'Valore stimato'}</label><input class="input" id="xVal" inputmode="decimal" value="${d.value !== '' ? String(d.value).replace('.', ',') : ''}" placeholder="0,00"></div>
    </div>
    <div class="form-foot">
      ${x ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;
  openModal(x ? 'Modifica' : liability ? 'Nuovo debito' : 'Nuovo bene', html, {
    onMount(b) {
      const kind = b.querySelector('#xKind');
      kind.onchange = () => { b.querySelector('#xValLbl').textContent = ASSET_KINDS[kind.value] ? 'Debito residuo' : 'Valore stimato'; };
      b.querySelector('#save').onclick = () => {
        const name = val(b, '#xName'), value = round2(Math.abs(parseNum(val(b, '#xVal'))));
        if (!name || isNaN(value)) { toast('Nome e valore sono obbligatori', 'error'); return; }
        upsert('assets', { id: x?.id, name, kind: kind.value, value, liability: !!ASSET_KINDS[kind.value], valueDate: todayISO() });
        closeModal(); toast('Salvato');
      };
      b.querySelector('#del')?.addEventListener('click', async () => {
        if (await confirmDlg(`Eliminare “${esc(x.name)}”?`, { ok: 'Elimina', danger: true })) { remove('assets', x.id); toast('Eliminato'); }
      });
    },
  });
}

// ---------------- Categoria ----------------
export function categoryForm(id) {
  const c = id ? get('categories', id) : null;
  const d = c || { name: '', icon: '🏷️', type: 'expense', group: 'want', keywords: [], budget: 0, noSpend: false };
  const html = `
    <div class="row2">
      <div class="field"><label for="cName">Nome</label><input class="input" id="cName" value="${esc(d.name)}" autofocus></div>
      <div class="field"><label for="cIcon">Icona (emoji)</label><input class="input" id="cIcon" value="${esc(d.icon)}" maxlength="4"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="cType">Tipo</label><select class="input" id="cType"><option value="expense" ${d.type === 'expense' ? 'selected' : ''}>Uscita</option><option value="income" ${d.type === 'income' ? 'selected' : ''}>Entrata</option></select></div>
      <div class="field"><label for="cGroup">Gruppo (regola 50/30/20)</label><select class="input" id="cGroup"><option value="need" ${d.group === 'need' ? 'selected' : ''}>Necessità</option><option value="want" ${d.group === 'want' ? 'selected' : ''}>Desideri</option><option value="saving" ${d.group === 'saving' ? 'selected' : ''}>Risparmio / investimento</option></select></div>
    </div>
    <div class="field"><label for="cKw">Parole chiave per la categorizzazione automatica</label><textarea class="input" id="cKw" placeholder="separate da virgola">${esc((d.keywords || []).join(', '))}</textarea>
      <span class="hint">Se la descrizione di un movimento contiene una di queste parole, la categoria viene assegnata da sola. L’app impara anche dalle tue correzioni.</span></div>
    <label class="check"><input type="checkbox" id="cNo" ${d.noSpend ? 'checked' : ''}> Non conteggiare come spesa (es. versamenti su investimenti o risparmio)</label>
    <div class="form-foot">
      ${c ? '<button class="btn danger" id="del" type="button">Elimina</button>' : '<span></span>'}
      <div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="save" type="button">Salva</button></div>
    </div>`;
  openModal(c ? 'Modifica categoria' : 'Nuova categoria', html, {
    onMount(b) {
      b.querySelector('#save').onclick = () => {
        const name = val(b, '#cName'); if (!name) { toast('Inserisci un nome', 'error'); return; }
        const type = val(b, '#cType');
        upsert('categories', { id: c?.id, name, icon: val(b, '#cIcon') || '🏷️', type, group: type === 'income' ? 'income' : val(b, '#cGroup'), keywords: val(b, '#cKw').split(/[,\n]/).map(s => s.trim()).filter(Boolean), noSpend: b.querySelector('#cNo').checked, budget: d.budget || 0 });
        closeModal(); toast('Categoria salvata');
      };
      b.querySelector('#del')?.addEventListener('click', async () => {
        const n = list('transactions').filter(t => t.categoryId === c.id).length;
        const fallback = c.type === 'income' ? 'cat_altroin' : 'cat_altro';
        if (c.id === fallback) { toast('Questa categoria non si può eliminare', 'error'); return; }
        if (await confirmDlg(`Eliminare “${esc(c.name)}”?${n ? ` I ${n} movimenti collegati passeranno a “${esc(catById(fallback)?.name)}”.` : ''}`, { ok: 'Elimina', danger: true })) {
          for (const t of list('transactions').filter(t => t.categoryId === c.id)) upsert('transactions', { ...t, categoryId: fallback }, { silent: true });
          for (const [k, r] of Object.entries(state.rules)) if (r.c === c.id) delete state.rules[k];
          remove('categories', c.id); toast('Categoria eliminata');
        }
      });
    },
  });
}

// ---------------- Import CSV / Excel ----------------
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/xlsx.full.min.js';
    s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error('Impossibile caricare il lettore Excel'));
    document.head.appendChild(s);
  });
}

function parseCSV(text) {
  const first = text.split(/\r?\n/).slice(0, 15).join('\n');
  const delim = [';', ',', '\t', '|'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (/\.(xlsx|xls|xlsm|ods)$/.test(name)) {
    const XLSX = await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }).filter(r => r.some(c => String(c).trim()));
  }
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(buf);
  return parseCSV(text.replace(/^\ufeff/, ''));
}

function guessHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const s = rows[i].map(c => String(c).toLowerCase()).join(' | ');
    if (/data|date/.test(s) && /(importo|amount|descrizione|operazione|causale|entrate|uscite|accrediti|addebiti|dettagli)/.test(s)) return i;
  }
  return 0;
}
function guessCol(headers, re, not) { return headers.findIndex(h => re.test(String(h).toLowerCase()) && !(not && not.test(String(h).toLowerCase()))); }

export async function importWizard() {
  const html = `
    <div class="notice">Importa l’estratto conto esportato dalla tua banca (CSV o Excel). Le categorie vengono assegnate automaticamente e i duplicati vengono riconosciuti. Il file viene letto solo sul tuo dispositivo.</div>
    <div class="field"><label for="impFile">File (.csv, .xlsx, .xls)</label><input class="input" type="file" id="impFile" accept=".csv,.txt,.xlsx,.xls,.xlsm,.ods"></div>
    <div id="impMap"></div>`;
  openModal('Importa movimenti', html, {
    wide: true,
    onMount(b) {
      b.querySelector('#impFile').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { const rows = await readFile(f); if (!rows.length) throw new Error('File vuoto'); renderMapping(b.querySelector('#impMap'), rows); }
        catch (err) { toast(err.message || 'File non leggibile', 'error'); }
      };
    },
  });
}

function renderMapping(box, rows) {
  let hdr = guessHeader(rows);
  const opts = (headers, sel, allowNone) => (allowNone ? `<option value="-1">— nessuna —</option>` : '') + headers.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(String(h) || `Colonna ${i + 1}`)}</option>`).join('');
  const draw = () => {
    const headers = rows[hdr].map(String);
    const cDate = Math.max(0, guessCol(headers, /data( contabile| operazione)?$|^data|date|giorno/, /valuta/));
    let cDesc = guessCol(headers, /descrizione|operazione|causale|description|beneficiario|esercente/);
    if (cDesc < 0) cDesc = Math.min(1, headers.length - 1);
    const cDesc2 = guessCol(headers, /dettagli|detail|note|controparte/);
    const cAmt = guessCol(headers, /importo|amount|valore|ammontare/);
    const cIn = guessCol(headers, /entrate|accrediti|avere|credit/);
    const cOut = guessCol(headers, /uscite|addebiti|dare|debit/);
    const split = cAmt < 0 && cIn >= 0 && cOut >= 0;
    box.innerHTML = `
      <div class="row3">
        <div class="field"><label>Riga intestazione</label><select class="input" id="mHdr">${rows.slice(0, 40).map((r, i) => `<option value="${i}" ${i === hdr ? 'selected' : ''}>${i + 1}: ${esc(r.slice(0, 3).join(' · ').slice(0, 40))}</option>`).join('')}</select></div>
        <div class="field"><label>Colonna data</label><select class="input" id="mDate">${opts(headers, cDate)}</select></div>
        <div class="field"><label>Conto di destinazione</label><select class="input" id="mAcc">${accOptions(localStorage.getItem('gruzzolo:lastAcc') || 'acc_main')}</select></div>
      </div>
      <div class="row3">
        <div class="field"><label>Descrizione</label><select class="input" id="mDesc">${opts(headers, cDesc)}</select></div>
        <div class="field"><label>Descrizione aggiuntiva</label><select class="input" id="mDesc2">${opts(headers, cDesc2, true)}</select></div>
        <div class="field"><label>Formato importi</label><select class="input" id="mMode"><option value="signed" ${!split ? 'selected' : ''}>Una colonna (+/−)</option><option value="split" ${split ? 'selected' : ''}>Entrate e uscite separate</option></select></div>
      </div>
      <div class="row3" id="mAmts">
        <div class="field" data-m="signed"><label>Importo</label><select class="input" id="mAmt">${opts(headers, cAmt < 0 ? headers.length - 1 : cAmt)}</select></div>
        <div class="field" data-m="split"><label>Entrate</label><select class="input" id="mIn">${opts(headers, cIn, true)}</select></div>
        <div class="field" data-m="split"><label>Uscite</label><select class="input" id="mOut">${opts(headers, cOut, true)}</select></div>
        <label class="check" data-m="signed" style="align-self:end"><input type="checkbox" id="mInv"> Inverti segno (spese positive)</label>
      </div>
      <div id="mPrev"></div>`;
    const $ = s => box.querySelector(s);
    const modeVis = () => box.querySelectorAll('[data-m]').forEach(el => el.hidden = el.dataset.m !== $('#mMode').value);
    modeVis();
    $('#mHdr').onchange = () => { hdr = +$('#mHdr').value; draw(); };
    box.querySelectorAll('select:not(#mHdr), input[type=checkbox]#mInv').forEach(el => el.addEventListener('change', () => { modeVis(); preview(); }));
    preview();
  };

  let parsed = [];
  const preview = () => {
    const $ = s => box.querySelector(s);
    const m = { date: +$('#mDate').value, desc: +$('#mDesc').value, desc2: +$('#mDesc2').value, mode: $('#mMode').value, amt: +$('#mAmt').value, in: +$('#mIn').value, out: +$('#mOut').value, inv: $('#mInv').checked, acc: $('#mAcc').value };
    const existing = new Set(list('transactions').map(t => `${t.date}|${(+t.amount).toFixed(2)}|${t.type}|${normalize(t.description).slice(0, 24)}`));
    const cats = list('categories');
    parsed = [];
    for (const r of rows.slice(hdr + 1)) {
      const date = parseDate(r[m.date]);
      if (!date) continue;
      let amount;
      if (m.mode === 'signed') { amount = parseNum(r[m.amt]); if (m.inv) amount = -amount; }
      else { const i = m.in >= 0 ? Math.abs(parseNum(r[m.in]) || 0) : 0; const o = m.out >= 0 ? Math.abs(parseNum(r[m.out]) || 0) : 0; amount = i - o; }
      if (!amount || isNaN(amount)) continue;
      let description = String(r[m.desc] ?? '').trim();
      if (m.desc2 >= 0 && r[m.desc2] && String(r[m.desc2]).trim() !== description) description = `${description} – ${String(r[m.desc2]).trim()}`.replace(/^ – /, '');
      description = description.replace(/\s+/g, ' ').slice(0, 140);
      const type = amount < 0 ? 'expense' : 'income';
      const abs = round2(Math.abs(amount));
      const dup = existing.has(`${date}|${abs.toFixed(2)}|${type}|${normalize(description).slice(0, 24)}`);
      const categoryId = suggestCategory(description, type, cats, state.rules) || (type === 'income' ? 'cat_altroin' : 'cat_altro');
      parsed.push({ date, description, amount: abs, type, categoryId, dup, include: !dup, accountId: m.acc });
    }
    const nDup = parsed.filter(p => p.dup).length;
    const auto = parsed.filter(p => p.categoryId !== 'cat_altro' && p.categoryId !== 'cat_altroin').length;
    $('#mPrev').innerHTML = parsed.length ? `
      <p class="small muted">${parsed.length} movimenti riconosciuti · ${auto} categorizzati automaticamente${nDup ? ` · <b>${nDup} già presenti</b> (esclusi)` : ''}. Puoi correggere le categorie: l’app imparerà.</p>
      <div class="tbl-wrap" style="max-height:44vh;overflow:auto"><table class="tbl"><thead><tr><th></th><th>Data</th><th>Descrizione</th><th class="r">Importo</th><th>Categoria</th></tr></thead><tbody>
      ${parsed.slice(0, 1500).map((p, i) => `<tr${p.dup ? ' style="opacity:.5"' : ''}><td><input type="checkbox" data-i="${i}" ${p.include ? 'checked' : ''}></td><td>${p.date.split('-').reverse().join('/')}</td><td style="white-space:normal;min-width:200px">${esc(p.description)}</td><td class="r">${p.type === 'expense' ? '−' : '+'}${money(p.amount)}</td><td><select data-c="${i}">${catOptions(p.type, p.categoryId)}</select></td></tr>`).join('')}
      </tbody></table></div>
      <div class="form-foot"><span class="small muted" id="mCount"></span><div class="actions"><button class="btn" data-close type="button">Annulla</button><button class="btn primary" id="mGo" type="button">Importa</button></div></div>`
      : '<div class="notice warn">Nessun movimento riconosciuto con queste impostazioni: controlla la riga di intestazione e le colonne.</div>';
    const count = () => { const c = $('#mCount'); if (c) c.textContent = `${parsed.filter(p => p.include).length} selezionati`; };
    count();
    box.querySelectorAll('[data-i]').forEach(cb => cb.onchange = () => { parsed[+cb.dataset.i].include = cb.checked; count(); });
    box.querySelectorAll('[data-c]').forEach(sel => sel.onchange = () => { const p = parsed[+sel.dataset.c]; p.categoryId = sel.value; p.touched = true; });
    $('#mGo')?.addEventListener('click', () => {
      const sel = parsed.filter(p => p.include);
      for (const p of sel) {
        upsert('transactions', { type: p.type, amount: p.amount, date: p.date, description: p.description, categoryId: p.categoryId, accountId: p.accountId, note: 'Importato' }, { silent: true });
        if (p.touched) learnRule(p.description, p.categoryId);
      }
      localStorage.setItem('gruzzolo:lastAcc', m.acc);
      commit();
      closeModal();
      toast(`${sel.length} movimenti importati`);
    });
  };
  draw();
}
