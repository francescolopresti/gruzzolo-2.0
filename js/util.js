// Utility condivise
export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

let CUR = 'EUR';
export const setCurrency = c => { CUR = c || 'EUR'; };
export const money = (n, opts = {}) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: CUR, maximumFractionDigits: opts.dec ?? 2, minimumFractionDigits: opts.dec ?? 2 }).format(n || 0);
export const money0 = n => money(n, { dec: 0 });
export const pct = (n, d = 0) => `${(n * 100).toFixed(d).replace('.', ',')}%`;

const z = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const curMonth = () => todayISO().slice(0, 7);
export const monthOf = iso => String(iso).slice(0, 7);

export function addMonths(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  m += n;
  while (m > 12) { m -= 12; y++; }
  while (m < 1) { m += 12; y--; }
  return `${y}-${z(m)}`;
}
export const daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export function monthLabel(ym, short = false) {
  const [y, m] = ym.split('-').map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString('it-IT', short ? { month: 'short', year: '2-digit' } : { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function dayLabel(iso) {
  const d = new Date(iso + 'T12:00:00');
  const t = todayISO();
  const y = toISO(new Date(Date.now() - 864e5));
  if (iso === t) return 'Oggi';
  if (iso === y) return 'Ieri';
  const s = d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

// Avanza una data secondo la frequenza, mantenendo il giorno "ancora" (es. il 31)
export function addInterval(iso, freq, anchorDay) {
  const d = new Date(iso + 'T12:00:00');
  if (freq === 'weekly') { d.setDate(d.getDate() + 7); return toISO(d); }
  const months = freq === 'yearly' ? 12 : freq === 'quarterly' ? 3 : freq === 'semiannual' ? 6 : 1;
  const day = anchorDay || d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}
export const FREQ = {
  weekly: { label: 'Settimanale', perMonth: 52 / 12 },
  monthly: { label: 'Mensile', perMonth: 1 },
  quarterly: { label: 'Trimestrale', perMonth: 1 / 3 },
  semiannual: { label: 'Semestrale', perMonth: 1 / 6 },
  yearly: { label: 'Annuale', perMonth: 1 / 12 },
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// Interpreta numeri in formato italiano o inglese: "1.234,56", "12,5", "1,234.56", "-45"
export function parseNum(v) {
  if (typeof v === 'number') return v;
  if (v == null) return NaN;
  let s = String(v).trim().replace(/[€$£\s\u00a0]/g, '');
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/,\d{1,2}$/.test(s) || /^[+-]?\d+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return neg ? -n : n;
}

// Interpreta date in vari formati (gg/mm/aaaa, aaaa-mm-gg, Date, seriali Excel)
export function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return toISO(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) { // seriale Excel
    const d = new Date(Math.round((v - 25569) * 864e5)); return toISO(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${z(+m[2])}-${z(+m[3])}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return `${y}-${z(+m[2])}-${z(+m[1])}`; }
  return null;
}

export const sum = arr => arr.reduce((a, b) => a + (b || 0), 0);
export const round2 = n => Math.round(n * 100) / 100;
export function median(arr) { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Markdown minimale (per le risposte dell'AI) – l'input viene prima escapato
export function miniMarkdown(md) {
  const lines = esc(md).split(/\r?\n/);
  let html = '', list = null;
  const inline = t => t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>').replace(/`(.+?)`/g, '<code>$1</code>');
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^#{1,6}\s+(.*)/))) { close(); html += `<h4>${inline(m[1])}</h4>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if (!l.trim()) close();
    else { close(); html += `<p>${inline(l)}</p>`; }
  }
  close();
  return html;
}
