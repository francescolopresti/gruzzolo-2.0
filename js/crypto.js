// Cifratura end-to-end: PBKDF2-SHA256 (310.000 iterazioni) → AES-GCM 256
// I dati lasciano il dispositivo solo cifrati; GitHub vede solo testo cifrato.
const enc = new TextEncoder();
const dec = new TextDecoder();
const ITER = 310000;

export function b64(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const keyCache = new Map();
async function deriveKey(pass, salt, iter = ITER) {
  const k = `${iter}|${b64(salt)}|${pass}`;
  if (keyCache.has(k)) return keyCache.get(k);
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache.set(k, key);
  return key;
}

export async function encryptJSON(obj, pass, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { app: 'gruzzolo', v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, cipher: 'AES-256-GCM', salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export async function decryptJSON(env, pass) {
  const key = await deriveKey(pass, unb64(env.salt), env.iter || ITER);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
  return JSON.parse(dec.decode(pt));
}
