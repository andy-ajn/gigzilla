// Loaded in <head> so the chosen colours apply before anything is drawn. Dark is the default.
const Theme = {
  key: 'gig-diary-theme',
  get() { return document.documentElement.dataset.theme || 'dark'; },
  apply(t) {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name=theme-color]').content = t === 'light' ? '#f7f5fc' : '#150f22';
  },
  set(t) { this.apply(t); try { localStorage.setItem(this.key, t); } catch { /* lasts until the app closes */ } }
};
try { Theme.apply(localStorage.getItem(Theme.key) === 'light' ? 'light' : 'dark'); } catch { Theme.apply('dark'); }
