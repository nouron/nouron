// Writes build/sw.js for the offline build: precaches every file of the build, images included.
// ponytail: one cache with everything (~70 MB); split images into runtime caching if the install gets too heavy.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../build', import.meta.url).pathname;
const hash = createHash('sha256');
const files = readdirSync(root, { recursive: true })
	.map((name) => join(root, name))
	.filter((file) => statSync(file).isFile() && relative(root, file) !== 'sw.js')
	.sort()
	.map((file) => {
		let url = '/' + relative(root, file);
		hash.update(url).update(readFileSync(file));
		// Static servers redirect /index.html; a redirected response cannot answer a navigation.
		if (url === '/index.html') url = '/';
		return url;
	});
const cache = 'nouron-' + hash.digest('hex').slice(0, 12);

writeFileSync(
	join(root, 'sw.js'),
	`const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) =>
	e.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith('nouron-') && k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	)
);
self.addEventListener('fetch', (e) => {
	if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
	const key = e.request.mode === 'navigate' ? '/' : e.request;
	e.respondWith(caches.match(key, { ignoreSearch: true }).then((hit) => hit ?? fetch(e.request)));
});
`
);
console.log(`sw.js: ${files.length} files, ${cache}`);
