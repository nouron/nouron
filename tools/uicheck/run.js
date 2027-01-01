// Plays a whole run in the browser, Sol by Sol with the real buttons, and prints the Nexus card of every Sol.
//   tools/uicheck/uicheck start build
//   node tools/uicheck/run.js <out dir> [--seed=1] [--answers=yes,no,silent] [--until=76] [--save=<scenario or path>]
// Takes about 2 s per Sol; start two or three seeds side by side. The colony gets supplies and lasting buildings,
// so the run says nothing about difficulty. The start save comes from `npm run scenario -- pre-phase2` in game/.
const fs = require('fs');
const path = require('path');
const { open } = require('./lib.cjs');

const option = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const out = process.argv[2] || '.';
const seed = option('seed', '1');
const answers = option('answers', 'yes,no').split(',');
const until = Number(option('until', '76'));
const save = option('save', 'pre-phase2-hangar-1');

function startSave() {
    const source = fs.existsSync(save) ? save : path.join(__dirname, '../../storage/scenarios', `${save}.json`);
    const session = JSON.parse(fs.readFileSync(source, 'utf8'));
    const { state } = session.run;
    state.seed = seed;
    Object.assign(state.resources, { credits: 30000, organics: 5000, regolith: 5000, compounds: 50 });
    state.buildings.forEach((b) => (b.statusPoints = 900));
    const file = path.join(out, `run-${seed}.json`);
    fs.writeFileSync(file, JSON.stringify(session));
    return file;
}

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const { browser, page, errors, go } = await open({ phone: true, scenario: startSave() });
    page.setDefaultTimeout(8000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const log = (...line) => console.log(`[${seed}]`, ...line);
    const press = (locator) => locator.evaluate((b) => b.click()).catch(() => {}); // it may be gone already
    const solButton = page.locator('button[aria-label^="Sol "]').first();
    const readSol = async () => Number((await solButton.getAttribute('aria-label')).match(/\d+/)[0]);
    const nexus = async () => {
        await go('/command-center?card=nexus');
        for (let i = 0; i < 4 && (await page.getByRole('button', { name: 'Verstanden' }).count()); i++) {
            await press(page.getByRole('button', { name: 'Verstanden' }).first());
            await page.waitForTimeout(150);
        }
    };
    const card = page.locator('.cc-card').nth(2);
    let asked = 0;
    let sol = 0;

    try {
        for (;;) {
            await nexus();
            if (!(await card.count())) {
                log('ended at', page.url());
                break;
            }
            sol = await readSol();
            const text = (await card.innerText()).replace(/\n+/g, ' | ');
            log('Sol', sol, text.slice(0, 200));
            if (sol >= until) break;
            const yes = card.getByRole('button', { name: 'Zusagen' });
            if (await yes.count()) {
                const answer = answers[asked % answers.length];
                await page.screenshot({ path: path.join(out, `run-${seed}-sol${sol}.png`) });
                if (answer !== 'silent') {
                    await press(answer === 'yes' ? yes : card.getByRole('button', { name: 'Absagen' }));
                    await page.waitForTimeout(500);
                    log('  ->', answer, (await card.innerText()).replace(/\n+/g, ' | ').slice(0, 200));
                }
                if (answer !== 'silent' || text.includes('Am Ende dieses Sols')) asked++;
            }
            await press(solButton);
            // Confirm, skip the report, continue, until the next Sol stands in the header.
            for (let i = 0; ; i++) {
                if (i > 80) throw new Error(`Sol ${sol} does not end`);
                await page.waitForTimeout(120);
                if (!(await page.locator('.sol-overlay, .sol-dialog').count())) {
                    if (!(await solButton.count()) || (await readSol()) !== sol) break;
                    continue;
                }
                const next = page.locator('.sol-dialog .dialog-primary, .sol-overlay--report button:visible').last();
                await press((await next.count()) ? next : page.locator('.sol-overlay').first());
            }
        }
    } catch (e) {
        errors.push(e.message);
    }
    errors.forEach((e) => log('ERROR', e));
    log(errors.length ? 'failed' : 'ok', 'until Sol', sol);
    await browser.close();
    process.exit(errors.length ? 1 : 0);
})();
