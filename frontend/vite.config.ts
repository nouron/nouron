import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Offline dev server: the images Laravel would serve, straight from ../public/img.
const localImages: Plugin = {
	name: 'nouron-local-images',
	apply: () => process.env.VITE_LOCAL === '1',
	configureServer(server) {
		const root = resolve('../public/img');
		server.middlewares.use('/img', (req, res, next) => {
			const file = resolve(root, '.' + decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
			if (!file.startsWith(root + '/') || !existsSync(file) || !statSync(file).isFile()) return next();
			if (file.endsWith('.webp')) res.setHeader('Content-Type', 'image/webp');
			if (file.endsWith('.svg')) res.setHeader('Content-Type', 'image/svg+xml');
			createReadStream(file).pipe(res);
		});
	}
};

export default defineConfig({
	resolve: {
		alias:
			process.env.VITE_LOCAL === '1'
				? []
				: [{ find: '#lib/local.js', replacement: resolve('src/lib/local-stub.js') }]
	},
	plugins: [
		localImages,
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Pure SPA (ADR 0006): static build, client-side routing via fallback page.
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	// Design tokens come straight from docs/design-system; while Blade and Svelte coexist,
	// legacy framework-free JS/CSS (techtree canvas, AP bar) is shared from public/ instead of copied.
	server: { fs: { allow: ['../docs/design-system', '../public', '../game'] } }
});
