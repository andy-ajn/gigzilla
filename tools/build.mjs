// Copies app/ to dist/, fills in the version, and gives the offline cache a name that changes whenever any file does.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), src = path.join(root, 'app'), out = process.env.BUILD_TO ? path.resolve(process.env.BUILD_TO) : path.join(root, 'dist');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });

const edit = (file, fn) => { const p = path.join(out, file), before = fs.readFileSync(p, 'utf8'), after = fn(before); if (after === before) throw new Error(`Nothing to fill in: ${file}`); fs.writeFileSync(p, after); };
edit('js/config.js', s => s.replace("VERSION = 'dev'", `VERSION = '${version}'`));

// Get songs is off unless config.js has the setlist server's address. Tests build a copy with it on, in a folder of its own.
if (process.env.SETLIST_SERVER) edit('js/config.js', s => s.replace("SETLIST_SERVER = ''", `SETLIST_SERVER = '${process.env.SETLIST_SERVER}'`));
const server = fs.readFileSync(path.join(out, 'js/config.js'), 'utf8').match(/SETLIST_SERVER = '(.*)'/)[1];
if (server && !/^(https:\/\/[\w.-]+|http:\/\/localhost:\d+)$/.test(server)) throw new Error('SETLIST_SERVER must be like https://example.workers.dev, with nothing after it');
if (server) edit('index.html', s => s.replace('connect-src \'self\' https://musicbrainz.org', `$& ${server}`));

const files = fs.readdirSync(out, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(path.join(out, f)).isFile() && f !== 'sw.js').sort();
for (const f of files.filter(f => f.endsWith('.js'))) execFileSync(process.execPath, ['--check', path.join(out, f)], { stdio: 'inherit' });   // catches typing mistakes
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(out, f)));
hash.update(fs.readFileSync(path.join(out, 'sw.js')));
const build = `${version}-${hash.digest('hex').slice(0, 10)}`;
const offline = files.filter(f => !f.endsWith('LICENSE'));
edit('sw.js', s => s.replace('__BUILD__', build).replace('/*__FILES__*/', offline.map(f => `, '${f}'`).join('')));
console.log(`Built ${build}: ${files.length + 1} files in dist/`);
