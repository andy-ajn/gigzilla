// The menu that drops down from the top bar.
// Opening it adds a step to the browser's history, so the phone's Back closes the menu instead of leaving the page.
// Choosing a page replaces that step, so Back from there goes to the page the menu was opened on.
import { $ } from './ui.js';

const menu = $('#menu'), button = $('#menu-button');
const BEHIND = ['#searchbar', '#banners', '#view', '#add', '#tabs'];      // can't be reached while the menu is open
export const menuOpen = () => !menu.hidden;

function show(open) {
  if (open === menuOpen()) return;
  menu.hidden = !open;
  button.setAttribute('aria-expanded', open);
  document.body.classList.toggle('menu-open', open);
  for (const s of BEHIND) $(s).inert = open;
  (open ? $('[aria-current]', menu) || $('a', menu) : button).focus({ preventScroll: true });
}
function closeMenu() { show(false); if (history.state?.menu) history.back(); }

export function toggleMenu() {
  if (menuOpen()) return closeMenu();
  history.pushState({ menu: true }, '');
  show(true);
}
// Another page is being shown.
export const leaveMenu = () => show(false);
export function menuKey(e) {
  if (e.key !== 'Escape' || !menuOpen()) return false;
  closeMenu(); return true;
}

export function watchMenu() {
  if (history.state?.menu) history.back();         // the app was reloaded with the menu open
  addEventListener('popstate', e => show(!!e.state?.menu));
  menu.addEventListener('click', e => { if (e.target === menu) closeMenu(); });
  // Links in the menu and the top bar, while the menu is open.
  document.addEventListener('click', e => {
    const a = menuOpen() && e.target.closest('a[href^="#/"]'); if (!a) return;
    e.preventDefault();
    if (a.hash === (location.hash || '#/home')) closeMenu(); else location.replace(a.hash);
  });
}
