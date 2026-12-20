// Categorie predefinite + categorizzazione automatica (parole chiave + apprendimento)
// Gli ID sono fissi: così telefono e PC, inizializzati separatamente, non creano doppioni.

const C = (id, name, icon, type, group, keywords = [], extra = {}) =>
  ({ id: 'cat_' + id, name, icon, type, group, keywords, budget: 0, updatedAt: 1, ...extra });

export const DEFAULT_CATEGORIES = [
  // Uscite – necessità
  C('spesa', 'Spesa alimentare', '🛒', 'expense', 'need', ['esselunga', 'coop', 'conad', 'carrefour', 'lidl', 'eurospin', 'pam', 'panorama', 'iper', 'aldi', 'penny', 'unes', 'tigros', 'bennet', 'md discount', 'despar', 'crai', 'naturasi', 'il gigante', 'famila', 'sigma', 'supermercato', 'market', 'alimentari', 'macelleria', 'panificio', 'fruttivendolo']),
  C('casa', 'Casa e affitto', '🏠', 'expense', 'need', ['affitto', 'condominio', 'mutuo', 'ikea', 'leroy merlin', 'brico', 'obi', 'tecnomat', 'idraulico', 'elettricista', 'ferramenta']),
  C('bollette', 'Bollette e utenze', '💡', 'expense', 'need', ['enel', 'a2a', 'edison', 'hera', 'iren', 'sorgenia', 'eni plenitude', 'plenitude', 'octopus', 'tim', 'vodafone', 'windtre', 'wind tre', 'iliad', 'fastweb', 'ho mobile', 'very mobile', 'kena', 'acqua', 'gas', 'luce', 'metropolitana milanese', 'bolletta']),
  C('trasporti', 'Trasporti', '🚇', 'expense', 'need', ['atm', 'trenord', 'trenitalia', 'italo', 'uber', 'taxi', 'freenow', 'free now', 'itabus', 'flixbus', 'autostrade', 'telepass', 'parcheggio', 'easypark', 'mymetro', 'bikemi', 'lime', 'dott', 'tier', 'enjoy', 'share now', 'car sharing']),
  C('auto', 'Auto e carburante', '⛽', 'expense', 'need', ['eni', 'q8', 'ip', 'tamoil', 'esso', 'shell', 'agip', 'api', 'carburante', 'benzina', 'distributore', 'meccanico', 'gommista', 'assicurazione auto', 'revisione', 'bollo auto']),
  C('salute', 'Salute', '💊', 'expense', 'need', ['farmacia', 'parafarmacia', 'medico', 'dentista', 'ospedale', 'ticket', 'analisi', 'ottico', 'fisioterapia', 'clinica', 'cdi', 'poliambulatorio']),
  C('tasse', 'Tasse e contributi', '🏛️', 'expense', 'need', ['f24', 'agenzia entrate', 'inps', 'imu', 'tari', 'irpef', 'contributi', 'commercialista', 'pagopa', 'cassa forense', 'marca da bollo']),
  C('istruzione', 'Istruzione e lavoro', '📚', 'expense', 'need', ['universita', 'corso', 'udemy', 'coursera', 'libreria', 'feltrinelli', 'mondadori', 'certificazione', 'esame']),
  C('animali', 'Animali', '🐾', 'expense', 'need', ['veterinario', 'arcaplanet', 'zooplus', 'isola dei tesori', 'maxi zoo', 'pet']),
  // Uscite – desideri
  C('ristoranti', 'Ristoranti e bar', '🍕', 'expense', 'want', ['ristorante', 'pizzeria', 'trattoria', 'osteria', 'bar', 'caffe', 'mcdonald', 'burger king', 'kfc', 'deliveroo', 'glovo', 'just eat', 'justeat', 'starbucks', 'sushi', 'poke', 'pub', 'birreria', 'gelateria', 'pasticceria', 'bistrot', 'autogrill', 'old wild west', 'roadhouse', 'too good to go']),
  C('shopping', 'Shopping', '🛍️', 'expense', 'want', ['amazon', 'amzn', 'zalando', 'h&m', 'hm', 'zara', 'decathlon', 'mediaworld', 'unieuro', 'euronics', 'ebay', 'aliexpress', 'temu', 'shein', 'primark', 'uniqlo', 'ovs', 'coin', 'rinascente', 'apple store', 'subito', 'vinted', 'nike', 'adidas', 'foot locker']),
  C('svago', 'Svago e tempo libero', '🎉', 'expense', 'want', ['cinema', 'uci', 'the space', 'arcadia', 'teatro', 'concerto', 'ticketone', 'vivaticket', 'steam', 'playstation', 'nintendo', 'xbox', 'museo', 'discoteca', 'bowling', 'escape']),
  C('abbonamenti', 'Abbonamenti digitali', '📺', 'expense', 'want', ['netflix', 'spotify', 'disney', 'prime video', 'amazon prime', 'dazn', 'now tv', 'nowtv', 'sky', 'apple com bill', 'apple music', 'icloud', 'google one', 'google storage', 'youtube premium', 'chatgpt', 'openai', 'claude', 'anthropic', 'adobe', 'microsoft', 'office', 'dropbox', 'audible', 'kindle unlimited', 'crunchyroll', 'paramount', 'tidal', 'deezer', 'nordvpn', 'proton', 'github', 'patreon', 'twitch']),
  C('sport', 'Sport e benessere', '🏋️', 'expense', 'want', ['palestra', 'virgin active', 'mcfit', 'mc fit', 'fitactive', 'anytime fitness', 'piscina', 'yoga', 'parrucchiere', 'barbiere', 'estetista', 'sephora', 'douglas', 'kiko', 'profumeria', 'acqua e sapone', 'tigota']),
  C('viaggi', 'Viaggi', '✈️', 'expense', 'want', ['booking', 'airbnb', 'ryanair', 'easyjet', 'wizz', 'ita airways', 'volotea', 'vueling', 'lufthansa', 'hotel', 'expedia', 'trivago', 'edreams', 'skyscanner', 'aeroporto', 'sea milano', 'b&b', 'ostello']),
  C('regali', 'Regali e donazioni', '🎁', 'expense', 'want', ['regalo', 'donazione', 'fiorista', 'fiori', 'unicef', 'emergency', 'msf']),
  C('altro', 'Altre spese', '📦', 'expense', 'want', ['prelievo', 'atm prelievo', 'commissione', 'canone']),
  // Investimenti/risparmio: escluso dalle "spese", conta come risparmio
  C('invest', 'Investimenti e risparmio', '📈', 'expense', 'saving', ['etf', 'pac', 'directa', 'fineco', 'degiro', 'scalable', 'trade republic', 'moneyfarm', 'satispay risparmi', 'conto deposito', 'fondo pensione', 'bitpanda', 'coinbase', 'binance'], { noSpend: true }),
  // Entrate
  C('stipendio', 'Stipendio', '💼', 'income', 'income', ['stipendio', 'salario', 'emolumenti', 'retribuzione', 'cedolino', 'busta paga', 'tredicesima', 'quattordicesima']),
  C('autonomo', 'Lavoro autonomo', '🧾', 'income', 'income', ['fattura', 'compenso', 'parcella', 'consulenza', 'prestazione']),
  C('rimborsi', 'Rimborsi', '↩️', 'income', 'income', ['rimborso', 'reso', 'storno', 'cashback', 'refund']),
  C('rendite', 'Interessi e dividendi', '🪙', 'income', 'income', ['interessi', 'dividendo', 'cedola', 'dividend']),
  C('altroin', 'Altre entrate', '💰', 'income', 'income', ['regalo ricevuto', 'vendita', 'vinted', 'subito']),
];

export const GROUPS = { need: 'Necessità', want: 'Desideri', saving: 'Risparmio', income: 'Entrata' };

const NOISE = /\b(pagamento|pagam|pag|pos|carta|crt|acquisto|acq|bonifico|bon|sdd|addebito|add|accredito|del|dal|al|presso|n|nr|num|ord|op|operazione|bancomat|contactless|visa|mastercard|maestro|debit|credit|it|ita|italy|italia|eur|euro|srl|spa|s r l|s p a|snc|sas|online|www|com|it|ref|rif|id|cod|via|mi|milano|tramite|apple pay|google pay|gpay|paypal|satispay|da|a|di|e)\b/g;

export function normalize(desc) {
  return String(desc || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[0-9]+/g, ' ')
    .replace(/[*#/\\.,:;_\-+()'"|<>[\]{}=!?%°]+/g, ' ')
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ').trim();
}

// Chiave "esercente": prime due parole significative
export function merchantKey(desc) {
  const n = normalize(desc);
  return n.split(' ').filter(w => w.length > 1).slice(0, 2).join(' ') || n;
}

// Nome leggibile dell'esercente (per report)
export function merchantName(desc) {
  const k = merchantKey(desc);
  return k ? k.replace(/\b\w/g, c => c.toUpperCase()) : '—';
}

function kwMatch(n, kw) {
  const k = normalize(kw) || kw.toLowerCase();
  if (!k) return false;
  if (k.length <= 4) return (' ' + n + ' ').includes(' ' + k + ' ');
  return n.includes(k);
}

/**
 * Suggerisce la categoria per una descrizione.
 * 1) regole apprese dalle tue correzioni  2) parole chiave delle categorie
 */
export function suggestCategory(desc, type, categories, rules = {}) {
  const n = normalize(desc);
  if (!n) return null;
  const valid = new Set(categories.filter(c => c.type === (type === 'income' ? 'income' : 'expense')).map(c => c.id));
  const mk = merchantKey(desc);
  const r = rules[mk];
  if (r && valid.has(r.c)) return r.c;
  // regola appresa contenuta nel testo (es. "netflix" dentro "netflix com amsterdam")
  let best = null, bestLen = 0;
  for (const [k, v] of Object.entries(rules)) {
    if (k.length >= 4 && valid.has(v.c) && n.includes(k) && k.length > bestLen) { best = v.c; bestLen = k.length; }
  }
  if (best) return best;
  for (const c of categories) {
    if (!valid.has(c.id)) continue;
    for (const kw of c.keywords || []) {
      if (kwMatch(n, kw) && kw.length > bestLen) { best = c.id; bestLen = kw.length; }
    }
  }
  return best;
}
