// Analisi della spesa: motore locale (gratuito, offline) + AI opzionale (Gemini o API compatibile OpenAI)
import { list, monthStats, catById, catName, catIcon, isNoSpend, subsMonthly, netWorth, txInMonth } from './store.js';
import { addMonths, curMonth, daysInMonth, money0, money, pct, round2, sum, median, monthLabel, todayISO, FREQ } from './util.js';
import { merchantKey, merchantName } from './categorize.js';

const AI_KEY = 'gruzzolo:ai';
export function getAiCfg() { try { return JSON.parse(localStorage.getItem(AI_KEY)) || { provider: 'gemini', model: 'gemini-2.5-flash' }; } catch { return { provider: 'gemini' }; } }
export function setAiCfg(c) { localStorage.setItem(AI_KEY, JSON.stringify(c)); }

function prevMonthsWithData(ym, n) {
  const out = [];
  for (let i = 1; i <= 12 && out.length < n; i++) {
    const m = addMonths(ym, -i);
    const s = monthStats(m);
    if (s.count > 0) out.push(s);
  }
  return out;
}

export function analyze(ym = curMonth()) {
  const ins = [];
  const s = monthStats(ym);
  const isCurrent = ym === curMonth();
  const day = isCurrent ? +todayISO().slice(8, 10) : daysInMonth(ym);
  const frac = day / daysInMonth(ym);
  const prev = prevMonthsWithData(ym, 3);
  const cats = list('categories').filter(c => c.type === 'expense' && !c.noSpend);

  if (s.count === 0 && prev.length === 0) {
    return { stats: s, insights: [{ level: 'info', icon: '👋', title: 'Inizia a registrare i movimenti', text: 'Aggiungi qualche spesa o importa l’estratto conto (CSV/Excel) dalle Impostazioni: l’analisi si attiva appena ci sono dati.' }], saving: 0 };
  }

  // le proiezioni hanno senso solo per spese frequenti (non per affitto o bollette pagate una volta al mese)
  const txCount = {};
  for (const t of list('transactions')) if (t.type === 'expense' && t.date >= addMonths(ym, -3) + '-01' && t.date < ym + '-01') txCount[t.categoryId] = (txCount[t.categoryId] || 0) + 1;
  const frequent = id => (txCount[id] || 0) / Math.max(1, prev.length) >= 4;

  // 1. Categorie sopra la media
  for (const c of cats) {
    const cur = s.byCat[c.id] || 0;
    if (!prev.length) break;
    const avg = sum(prev.map(p => p.byCat[c.id] || 0)) / prev.length;
    if (avg < 15 && cur < 50) continue;
    const proj = isCurrent && day >= 7 && frequent(c.id) ? cur / frac : cur;
    if (cur > avg * 1.2 && cur - avg > 25) {
      ins.push({ level: cur > avg * 1.6 ? 'danger' : 'warn', icon: c.icon, title: `${c.name}: +${pct(avg ? cur / avg - 1 : 1)} rispetto al solito`, text: `Hai speso ${money0(cur)}${isCurrent ? ' finora' : ''}, contro una media di ${money0(avg)} negli ultimi ${prev.length} mesi.`, saving: round2(cur - avg), cat: c.id });
    } else if (isCurrent && day >= 7 && proj > avg * 1.3 && proj - avg > 30) {
      ins.push({ level: 'warn', icon: c.icon, title: `${c.name}: andamento in crescita`, text: `Di questo passo chiuderai il mese a circa ${money0(proj)} (media ${money0(avg)}).`, saving: round2(proj - avg), cat: c.id });
    }
  }

  // 2. Budget
  for (const c of cats) {
    if (!(+c.budget > 0)) continue;
    const cur = s.byCat[c.id] || 0, b = +c.budget;
    if (cur >= b) ins.push({ level: 'danger', icon: '🚨', title: `Budget “${c.name}” superato`, text: `${money0(cur)} su ${money0(b)} (${pct(cur / b)}).`, cat: c.id });
    else if (cur >= b * 0.8) ins.push({ level: 'warn', icon: '⚠️', title: `Budget “${c.name}” quasi esaurito`, text: `Hai usato ${pct(cur / b)} del budget, restano ${money0(b - cur)}.`, cat: c.id });
    else if (isCurrent && day >= 7 && frequent(c.id) && cur / frac > b * 1.05) ins.push({ level: 'warn', icon: '📉', title: `“${c.name}”: rischi di sforare`, text: `Proiezione a fine mese: ${money0(cur / frac)} su un budget di ${money0(b)}.`, cat: c.id });
  }

  // 3. Tasso di risparmio
  if (s.income > 0) {
    const r = s.rate;
    if (r < 0) ins.push({ level: 'danger', icon: '🔥', title: 'Stai spendendo più di quanto entra', text: `Uscite ${money0(s.expense)} contro entrate ${money0(s.income)}: saldo ${money0(s.net)}.` });
    else if (r < 0.1) ins.push({ level: 'warn', icon: '🐷', title: `Risparmi solo il ${pct(r)} delle entrate`, text: 'Un obiettivo comune è almeno il 20%. Guarda le categorie “desideri” qui sotto per trovare margine.' });
    else if (r >= 0.2) ins.push({ level: 'good', icon: '✅', title: `Ottimo: risparmi il ${pct(r)} delle entrate`, text: `${money0(s.net)} messi da parte questo mese${s.invested ? `, di cui ${money0(s.invested)} già investiti` : ''}.` });
  }

  // 4. Regola 50/30/20
  if (s.income > 0) {
    let need = 0, want = 0;
    for (const [id, v] of Object.entries(s.byCat)) { const g = catById(id)?.group; if (g === 'need') need += v; else want += v; }
    if (want / s.income > 0.3) ins.push({ level: 'warn', icon: '⚖️', title: `Desideri al ${pct(want / s.income)} delle entrate`, text: `La regola 50/30/20 suggerisce max 30% (${money0(s.income * 0.3)}). Necessità: ${pct(need / s.income)}.`, saving: round2(want - s.income * 0.3) });
  }

  // 5. Abbonamenti
  const subs = list('subscriptions').filter(x => x.active !== false);
  const sm = subsMonthly();
  if (subs.length) {
    const top = [...subs].sort((a, b) => b.amount * FREQ[b.frequency].perMonth - a.amount * FREQ[a.frequency].perMonth).slice(0, 3);
    const inc = s.income || (prev[0]?.income ?? 0);
    ins.push({ level: subs.length >= 6 || (inc && sm / inc > 0.08) ? 'warn' : 'info', icon: '🔁', title: `Abbonamenti: ${money(sm)} al mese (${money0(sm * 12)} l’anno)`, text: `${subs.length} attivi. I più cari: ${top.map(t => `${t.name} (${money(t.amount * FREQ[t.frequency].perMonth)}/mese)`).join(', ')}. Ne usi davvero tutti?` });
  }

  // 6. Piccole spese frequenti (ultimi 30 giorni)
  const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const groups = {};
  for (const t of list('transactions')) {
    if (t.type !== 'expense' || t.date < from || isNoSpend(t.categoryId) || t.subscriptionId) continue;
    const k = merchantKey(t.description) || catName(t.categoryId);
    (groups[k] ||= []).push(+t.amount);
  }
  for (const [k, arr] of Object.entries(groups)) {
    const tot = sum(arr);
    if (arr.length >= 6 && tot / arr.length <= 15) ins.push({ level: 'info', icon: '☕', title: `Piccole spese ricorrenti: ${merchantName(k)}`, text: `${arr.length} volte negli ultimi 30 giorni per ${money(tot)} (circa ${money0(tot * 12)} l’anno). Dimezzarle varrebbe ${money0(tot * 6)} l’anno.`, saving: round2(tot / 2) });
  }

  // 7. Spese anomale
  const sixAgo = addMonths(ym, -6) + '-01';
  for (const t of txInMonth(ym)) {
    if (t.type !== 'expense' || isNoSpend(t.categoryId)) continue;
    const hist = list('transactions').filter(x => x.type === 'expense' && x.categoryId === t.categoryId && x.date >= sixAgo && x.id !== t.id).map(x => +x.amount);
    if (hist.length < 5) continue;
    const med = median(hist);
    if (+t.amount > 100 && +t.amount > med * 4) ins.push({ level: 'info', icon: '🔎', title: `Spesa insolita: ${t.description || catName(t.categoryId)}`, text: `${money(+t.amount)} il ${t.date.split('-').reverse().join('/')}, circa ${Math.round(t.amount / med)}× la tua spesa tipica in “${catName(t.categoryId)}”.` });
  }

  // 8. Trend trimestrale
  const last3 = [0, 1, 2].map(i => monthStats(addMonths(ym, -i)).expense);
  const prev3 = [3, 4, 5].map(i => monthStats(addMonths(ym, -i)).expense);
  if (!isCurrent && sum(prev3) > 0 && sum(last3) > sum(prev3) * 1.15) ins.push({ level: 'warn', icon: '📈', title: 'Spese in aumento nell’ultimo trimestre', text: `+${pct(sum(last3) / sum(prev3) - 1)} rispetto ai tre mesi precedenti.` });

  // 9. Spese non categorizzate
  const unc = (s.byCat['cat_altro'] || 0) + (s.byCat['none'] || 0) + (s.byCat['undefined'] || 0);
  if (s.expense > 0 && unc / s.expense > 0.15) ins.push({ level: 'info', icon: '🏷️', title: `${pct(unc / s.expense)} delle spese è in “Altre spese”`, text: 'Assegnale a una categoria: l’app impara dalle tue correzioni e categorizzerà da sola i movimenti simili.' });

  // 10. Weekend
  let we = 0, tot = 0;
  for (const t of txInMonth(ym)) {
    if (t.type !== 'expense' || catById(t.categoryId)?.group !== 'want') continue;
    const d = new Date(t.date + 'T12:00:00').getDay();
    tot += +t.amount; if (d === 0 || d === 6) we += +t.amount;
  }
  if (tot > 150 && we / tot > 0.5) ins.push({ level: 'info', icon: '🗓️', title: `Il ${pct(we / tot)} delle spese “desideri” è nel weekend`, text: `${money0(we)} spesi tra sabato e domenica: pianificare il weekend in anticipo aiuta a contenerle.` });

  const order = { danger: 0, warn: 1, info: 2, good: 3 };
  ins.sort((a, b) => order[a.level] - order[b.level] || (b.saving || 0) - (a.saving || 0));
  const saving = round2(sum(ins.filter(i => i.saving > 0 && i.level !== 'good').map(i => i.saving)));
  return { stats: s, insights: ins, saving };
}

export function topMerchants(ym, n = 8) {
  const g = {};
  for (const t of txInMonth(ym)) {
    if (t.type !== 'expense' || isNoSpend(t.categoryId)) continue;
    const k = merchantKey(t.description) || '—';
    g[k] ||= { name: merchantName(t.description), total: 0, count: 0 };
    g[k].total += +t.amount; g[k].count++;
  }
  return Object.values(g).sort((a, b) => b.total - a.total).slice(0, n).map(x => ({ ...x, total: round2(x.total) }));
}

// Sommario aggregato da inviare all'AI (niente singoli movimenti)
export function buildSummary(ym, includeMerchants = true) {
  const s = monthStats(ym);
  const prev = prevMonthsWithData(ym, 3);
  const nw = netWorth();
  const cats = list('categories').filter(c => c.type === 'expense' && !c.noSpend);
  return {
    mese: monthLabel(ym), mese_in_corso: ym === curMonth(), giorno_del_mese: ym === curMonth() ? +todayISO().slice(8, 10) : null,
    entrate: s.income, uscite: s.expense, investito: s.invested, tasso_risparmio: s.rate == null ? null : Math.round(s.rate * 100) + '%',
    spese_per_categoria: cats.map(c => ({ categoria: c.name, tipo: c.group === 'need' ? 'necessità' : 'desiderio', speso: round2(s.byCat[c.id] || 0), media_mesi_precedenti: prev.length ? round2(sum(prev.map(p => p.byCat[c.id] || 0)) / prev.length) : null, budget: +c.budget || null })).filter(x => x.speso || x.media_mesi_precedenti || x.budget),
    abbonamenti: list('subscriptions').filter(x => x.active !== false).map(x => ({ nome: x.name, costo_mensile: round2(x.amount * (FREQ[x.frequency]?.perMonth ?? 1)) })),
    top_esercenti: includeMerchants ? topMerchants(ym, 10).map(m => ({ nome: m.name, totale: m.total, volte: m.count })) : undefined,
    storico_6_mesi: [5, 4, 3, 2, 1, 0].map(i => { const x = monthStats(addMonths(ym, -i)); return { mese: x.ym, entrate: x.income, uscite: x.expense }; }),
    patrimonio: { liquidita: nw.cash, investimenti: nw.inv, altri_beni: nw.assets, debiti: nw.debts },
  };
}

export async function askAI(ym, { includeMerchants = true, question = '' } = {}) {
  const cfg = getAiCfg();
  if (!cfg.key && cfg.provider !== 'openai') throw new Error('Inserisci una API key nelle Impostazioni → Analisi AI');
  const summary = buildSummary(ym, includeMerchants);
  const system = 'Sei un consulente di finanza personale pratico e diretto. Rispondi in italiano, in Markdown con titoletti brevi e liste. Basati SOLO sui dati forniti (importi in euro). Non dare raccomandazioni su singoli titoli o prodotti finanziari specifici.';
  const prompt = `Ecco i dati aggregati delle mie finanze (JSON):\n\n${JSON.stringify(summary, null, 1)}\n\n${question ? `Domanda: ${question}\n\n` : ''}Analizza: 1) dove sto spendendo troppo e perché (confronta con medie e budget); 2) 3-5 azioni concrete con stima del risparmio mensile in euro; 3) un budget mensile consigliato per le categorie principali; 4) una nota sul patrimonio e sul tasso di risparmio. Se il mese è in corso, tieni conto che è parziale. Sii conciso.`;

  if (cfg.provider === 'gemini') {
    const model = cfg.model || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `Errore Gemini ${r.status}`);
    return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('') || 'Nessuna risposta.';
  }
  // API compatibile OpenAI (Groq, OpenRouter, Mistral, Ollama locale, OpenAI…)
  const base = (cfg.baseUrl || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key) headers.Authorization = `Bearer ${cfg.key}`;
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST', headers,
    body: JSON.stringify({ model: cfg.model || 'llama-3.3-70b-versatile', temperature: 0.4, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Errore API ${r.status}`);
  return j.choices?.[0]?.message?.content || 'Nessuna risposta.';
}

// Rileva possibili abbonamenti dallo storico (stesso esercente, importo simile, mesi diversi)
export function detectRecurring() {
  const subsNames = new Set(list('subscriptions').map(s => merchantKey(s.name)));
  const g = {};
  for (const t of list('transactions')) {
    if (t.type !== 'expense' || t.subscriptionId) continue;
    const k = merchantKey(t.description);
    if (!k || subsNames.has(k)) continue;
    (g[k] ||= []).push(t);
  }
  const out = [];
  for (const [k, txs] of Object.entries(g)) {
    const months = new Set(txs.map(t => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const amts = txs.map(t => +t.amount);
    const med = median(amts);
    const similar = txs.filter(t => Math.abs(t.amount - med) <= Math.max(1, med * 0.1));
    const sm = new Set(similar.map(t => t.date.slice(0, 7)));
    if (sm.size < 3 || similar.length > sm.size + 1) continue; // ~una volta al mese
    const last = similar.sort((a, b) => b.date.localeCompare(a.date))[0];
    out.push({ key: k, name: merchantName(last.description), amount: round2(med), categoryId: last.categoryId, accountId: last.accountId, lastDate: last.date, months: sm.size });
  }
  return out.sort((a, b) => b.amount - a.amount);
}
