# Nouron Frontend (SvelteKit, ADR 0006)

Static SPA. The game core in `../game` runs in the browser and answers the frontend's calls (`src/lib/local.js`);
the save game lives in IndexedDB. No server, no account.

```
source ~/.nvm/nvm.sh   # Node 22
(cd ../game && npm ci)  # the core's dependencies
npm ci
npm run dev             # http://localhost:5173
npm run build           # static site in build/, images and service worker included
```

After the first visit of a build the app starts without server or network. Browsers only allow that on HTTPS or
`localhost`.
