// Vorlage fuer Browser-Checks: alle Seiten eines Spielstands, Handy und Desktop, plus eine Wischgeste.
//   tools/uicheck/uicheck start build            # fertigen Build pruefen (vorher `npm run build` in frontend/)
//   node tools/uicheck/example.js <ausgabeverzeichnis> [spielstand]
//   tools/uicheck/uicheck stop
const fs = require('fs');
const { open, swipe } = require('./lib.cjs');
const out = (process.argv[2] || '.').replace(/\/?$/, '/');
const scenario = process.argv[3] || 'phase2-hangar-1';
const PAGES = ['lobby', 'colony', 'command-center', 'advisors', 'techtree', 'cantina', 'hangar', 'comm-log', 'nexus-db', 'codex', 'settings'];

async function check(name, phone) {
    const { browser, page, errors, go } = await open({ phone, scenario });
    for (const url of PAGES) {
        await go('/' + url);
        await page.screenshot({ path: `${out}${name}-${url}.png` });
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (wide > 0) console.log(`${name} ${url}: ${wide}px breiter als der Bildschirm`);
    }
    if (phone) {
        await go('/advisors');
        await swipe(page, [330, 400], [80, 400]);
        await page.screenshot({ path: `${out}${name}-advisors-swiped.png` });
    }
    errors.forEach((e) => console.log(`${name} FEHLER ${e}`));
    await browser.close();
    return errors.length;
}

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const failed = (await Promise.all([check('handy', true), check('desktop', false)])).some(Boolean);
    process.exit(failed ? 1 : 0);
})();
