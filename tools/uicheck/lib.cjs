// Browser helper for UI checks: finds Playwright and Chromium, loads a scenario save, does real touch swipes.
// Usage: see tools/uicheck/example.js. Playwright is installed by `tools/uicheck/uicheck start`.
const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE = path.join(os.homedir(), '.cache');
const { chromium } = require(
    process.env.PLAYWRIGHT_PATH || path.join(CACHE, 'nouron-uicheck/node_modules/playwright-core')
);
const BASE = process.env.UICHECK_FRONTEND || `http://localhost:${process.env.UICHECK_PORT || 5199}`;
const SCENARIOS = path.join(__dirname, '../../storage/scenarios');

// The installed Chromium rarely has the build number this playwright-core asks for, so name the binary.
function chromiumPath() {
    const root = path.join(CACHE, 'ms-playwright');
    const found = fs
        .readdirSync(root)
        .filter((d) => d.startsWith('chromium_headless_shell-'))
        .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
        .map((d) => path.join(root, d, 'chrome-headless-shell-linux64/chrome-headless-shell'))
        .find((f) => fs.existsSync(f));
    if (!found) throw new Error(`No headless Chromium in ${root}; run: npx playwright install chromium-headless-shell`);
    return found;
}

/** Opens the game. `phone` = the owner's phone (411x821, touch); `scenario` = file in storage/scenarios or a path. */
async function open({ phone = true, width, height, scenario } = {}) {
    const browser = await chromium.launch({ executablePath: chromiumPath() });
    const context = await browser.newContext({
        viewport: { width: width ?? (phone ? 411 : 1400), height: height ?? (phone ? 821 : 900) },
        hasTouch: phone,
        isMobile: phone,
        serviceWorkers: 'block', // otherwise an old build may answer
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const go = async (url) => {
        await page.goto(BASE + url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400); // entry animations
    };
    if (scenario) {
        const file = fs.existsSync(scenario) ? scenario : path.join(SCENARIOS, scenario.replace(/(\.json)?$/, '.json'));
        if (!fs.existsSync(file)) throw new Error(`${file} missing; create it in game/: npm run scenario -- <name>`);
        await go('/settings');
        await page.setInputFiles('input[type=file]', file);
        await page.locator('dialog[open] .dialog-primary').click();
        await page.waitForTimeout(2000);
    }
    return { browser, page, errors, go };
}

/** One finger from (x0, y0) to (x1, y1) in several steps, like a real swipe. Needs `phone: true`. */
async function swipe(page, [x0, y0], [x1, y1], steps = 8) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x: x0, y: y0 }]);
    for (let i = 1; i <= steps; i++) {
        await send('touchMove', [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }]);
        await page.waitForTimeout(16);
    }
    await send('touchEnd', []);
    await page.waitForTimeout(700);
}

module.exports = { open, swipe };
