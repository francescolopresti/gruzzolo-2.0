// Modali, conferme e stato UI condiviso
import { curMonth } from './util.js';

export const ui = { month: curMonth(), txFilter: { q: '', type: '', cat: '', acc: '', period: 'month' } };

const modal = () => document.getElementById('modal');
let onCloseCb = null;

export function openModal(title, html, { wide = false, onMount, onClose } = {}) {
  const m = modal();
  document.getElementById('modalTitle').textContent = title;
  const body = document.getElementById('modalBody');
  body.innerHTML = html;
  m.querySelector('.modal').classList.toggle('wide', wide);
  m.hidden = false;
  document.body.style.overflow = 'hidden';
  onCloseCb = onClose || null;
  onMount?.(body);
  const first = body.querySelector('[autofocus]');
  if (first && matchMedia('(min-width: 900px)').matches) setTimeout(() => first.focus(), 30);
  return body;
}

export function closeModal() {
  const m = modal();
  if (m.hidden) return;
  m.hidden = true;
  document.body.style.overflow = '';
  document.getElementById('modalBody').innerHTML = '';
  const cb = onCloseCb; onCloseCb = null; cb?.();
}

export const isModalOpen = () => !modal().hidden;

export function confirmDlg(text, { ok = 'Conferma', danger = false } = {}) {
  return new Promise(res => {
    let done = false;
    const body = openModal('Conferma', `<p style="line-height:1.5;margin:4px 0 18px">${text}</p>
      <div class="form-foot"><button class="btn" data-no type="button">Annulla</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes type="button">${ok}</button></div>`,
      { onClose: () => { if (!done) res(false); } });
    body.querySelector('[data-no]').onclick = () => { done = true; closeModal(); res(false); };
    body.querySelector('[data-yes]').onclick = () => { done = true; closeModal(); res(true); };
  });
}

export function initModal() {
  const m = modal();
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeSheet(); } });
  const sh = document.getElementById('sheet');
  sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('a')) closeSheet(); });
}

export function openSheet(html) { document.getElementById('sheetBody').innerHTML = html; document.getElementById('sheet').hidden = false; }
export function closeSheet() { document.getElementById('sheet').hidden = true; }
