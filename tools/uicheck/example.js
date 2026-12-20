// Vorlage fuer Browser-Checks des SvelteKit-Frontends.
//
// Vorbereitung:
//   tools/uicheck/uicheck start                  # Dev-Server auf Port 5199
//   Playwright: `npm i playwright-core` in einem Wegwerf-Ordner (nicht im Repo), Pfad per PLAYWRIGHT_PATH,
//     z. B. PLAYWRIGHT_PATH=/tmp/pw/node_modules/playwright-core. Chromium kommt aus ~/.cache/ms-playwright.
// Aufruf: node tools/uicheck/example.js <ausgabeverzeichnis>   (Screenshots landen dort)
// Danach: tools/uicheck/uicheck stop
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const BASE = process.env.UICHECK_FRONTEND || 'http://localhost:5199';
const out = (process.argv[2] || '.').replace(/\/?$/, '/');

(async () => {
    const b = await chromium.launch();
    const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
    p.on('pageerror', (e) => console.log('FEHLER', e.message));

    // Neuer Browser-Kontext: kein Spielstand, also in der Lobby einen Run starten.
    await p.goto(`${BASE}/lobby`);
    await p.waitForTimeout(1500);
    const start = p.locator('button', { hasText: /Neuen Run starten|Run starten/ }).first();
    for (let i = 0; i < 2 && (await start.count()); i++) {
        await start.click();
        await p.waitForTimeout(2500);
    }

    await p.goto(`${BASE}/colony`);
    await p.waitForTimeout(2500);
    await p.screenshot({ path: out + '1-colony.png' });

    // Hex-Feld anklicken (Bildschirmkoordinaten) und das Seitenpanel ansehen.
    await p.mouse.click(405, 497);
    await p.waitForTimeout(1000);
    await p.screenshot({ path: out + '2-tile-panel.png' });

    await b.close();
})();
