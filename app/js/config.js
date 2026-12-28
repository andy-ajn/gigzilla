// The app's name appears only here, in index.html and in the manifest. Internal names must not use it, because it may change.
export const APP_NAME = 'Gigzilla';
export const FILE_NAME = 'gigzilla';
export const VERSION = 'dev'; // the build puts the version from package.json here
// Prefix for everything kept in the browser. Gig Log shares the same storage area and uses "gig-log".
export const PREFIX = 'gig-diary';
// The web address of the setlist server, which turns on Get songs. Blank means off. Keep it blank until setlist.fm has
// agreed in writing that the app may keep songs: see setlist-server/README.md.
export const SETLIST_SERVER = '';
