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

## Staging

`.github/workflows/staging.yml` publishes the build to https://staging.nouron.de (Firebase Hosting, project in
`.firebaserc`): on every push to master, or from any branch with "Run workflow" in GitHub Actions. It stores no
key: Google trusts the workflow runs of this repository (Workload Identity Federation) and lets them act as the service
account `github-deploy`, which has only the role Firebase Hosting Admin.

`firebase.json` keeps search engines out and makes browsers revalidate every file without a content hash. The service
worker fills its cache through the browser cache, so a stale file there would end up in the new version.

Check the config locally: `npm run build && npx firebase-tools@16 emulators:start --only hosting --project demo-nouron`
(http://localhost:5055).
