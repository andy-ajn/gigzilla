// Small building blocks for the screens.
export const $ = (s, root = document) => root.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = n => n.toLocaleString('en-AU');
export const plural = (n, w, many = `${w}s`) => `${num(n)} ${n === 1 ? w : many}`;
export const link = (...parts) => '#/' + parts.map(encodeURIComponent).join('/');

let toastTimer;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}
// Tells a screen reader something that is already clear on screen.
export const say = msg => { $('#say').textContent = msg; };
export const hideToast = () => { $('#toast').hidden = true; };

// Asks a question and waits. body is HTML: escape any names in it. Resolves to the chosen button's value, or null if dismissed.
let closeOpen = null;
export function ask(title, body, buttons) {
  closeOpen?.();
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.setAttribute('aria-labelledby', 'ask-title');
    d.innerHTML = `<h2 id="ask-title">${esc(title)}</h2><div>${body}</div>${buttons.map((b, i) => `<button type="button" class="button ${b.primary ? 'primary' : b.danger ? 'danger' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}`;
    const finish = v => { if (!closeOpen) return; closeOpen = null; d.remove(); resolve(v); };
    closeOpen = () => finish(null);
    d.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) finish(buttons[b.dataset.i].value); });
    d.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
    d.addEventListener('close', () => finish(null));
    document.body.append(d);
    d.showModal();
  });
}
export const closeDialog = () => closeOpen?.();
export const tell = (title, body) => ask(title, body, [{ label: 'OK', value: true, primary: true }]);

export function bars(items) {
  const max = Math.max(1, ...items.map(i => i.n));
  return `<ul class="bars">${items.map(i => `<li>${i.href ? `<a href="${i.href}">` : '<div>'}
    <span class="label">${esc(i.name)}</span><span class="n">${num(i.n)}</span>
    <span class="track"><span style="width:${100 * i.n / max}%"></span></span>${i.href ? '</a>' : '</div>'}</li>`).join('')}</ul>`;
}
// marks is HTML: icons to show before the number at the side.
export const list = items => items.length ? `<ul class="list">${items.map(i => `<li><a href="${i.href}">
  <span><b>${esc(i.title)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span>
  ${i.marks ? `<span class="marks">${i.marks}<span class="n">${esc(i.side)}</span></span>` : i.side != null ? `<span class="n">${esc(i.side)}</span>` : ''}</a></li>`).join('')}</ul>` : '<p class="empty">Nothing matches.</p>';
// Choices for one genre: metal, then the rest. genres is already in order.
export function genreOptions(genres, selected, blank) {
  const opts = l => l.map(g => `<option value="${esc(g.id)}" ${g.id === selected ? 'selected' : ''}>${esc(g.name)}</option>`).join(''), group = (label, l) => l.length ? `<optgroup label="${label}">${opts(l)}</optgroup>` : '';
  return `<option value="">${esc(blank)}</option>${group('Metal', genres.filter(g => g.metal))}${group('Other genres', genres.filter(g => !g.metal))}`;
}
export const section = (title, body, note) => body ? `<section><h2>${esc(title)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}${body}</section>` : '';
export const tiles = (items, cls = '') => `<div class="tiles ${cls}">${items.map(([n, l, href]) =>
  `<${href ? `a href="${href}"` : 'div'} class="tile"><b>${typeof n === 'number' ? num(n) : esc(n)}</b><span>${esc(l)}</span></${href ? 'a' : 'div'}>`).join('')}</div>`;
export const fold = (title, body, open) => `<details ${open ? 'open' : ''}><summary>${esc(title)}</summary>${body}</details>`;
