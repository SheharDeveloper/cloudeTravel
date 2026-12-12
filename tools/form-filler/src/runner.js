/**
 * CloudTravel Form Filler: run with `npm start` (or start-filler.bat).
 *
 *  1. Pick the website form and the application.
 *  2. Chrome opens; you do the CAPTCHA / login and open the form.
 *  3. Type a command in this window:
 *       f = fill this page    c = check only    p = capture this page's fields (new map)
 *       a = change application    q = quit
 * It never clicks Save / Continue / Submit. Site popups (confirm/alert) are
 * shown here and YOU answer them.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { chromium } from 'playwright-core';
import { ivfEngine } from './browser-engine.js';
import { renderPanel, captureFields } from './page-tools.js';
import { listApplications, getApplication, usingDemo, ROOT } from './data.js';

const FORMS = path.join(ROOT, 'forms');
const c = { g: (s) => `\x1b[32m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m` };

// ---------- terminal input (one line at a time; site popups can jump in) ----------
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
// The newest question gets the next line (a site popup asked while the
// command prompt waits is answered first; the prompt then keeps waiting)
const waiters = [];
rl.on('line', (l) => { const w = waiters.pop(); if (w) w(l.trim()); });
const ask = (q) => { process.stdout.write(q); return new Promise((r) => waiters.push(r)); };

async function choose(title, items, label = (x) => x, zeroLabel = null) {
    console.log(`\n${c.b(title)}`);
    if (zeroLabel) console.log(`  0) ${zeroLabel}`);
    items.forEach((it, i) => console.log(`  ${i + 1}) ${label(it)}`));
    for (;;) {
        const a = await ask('Number: ');
        if (a === '') continue;
        const n = Number(a);
        if (n >= 1 && n <= items.length) return items[n - 1];
        if (n === 0 && zeroLabel) return null;
    }
}

// ---------- forms ----------
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function loadForms() {
    return fs.readdirSync(FORMS).filter((d) => fs.existsSync(path.join(FORMS, d, 'form.json'))).map((dir) => {
        const form = JSON.parse(fs.readFileSync(path.join(FORMS, dir, 'form.json'), 'utf8'));
        form.dir = dir;
        form.pageMaps = (form.pages || []).map((p) => JSON.parse(fs.readFileSync(path.join(FORMS, dir, p), 'utf8')));
        return form;
    });
}

async function newForm() {
    const name = await ask('Website name (e.g. "UK Visit Visa"): ');
    const startUrl = await ask('Start URL (https://...): ');
    const dir = slug(name);
    fs.mkdirSync(path.join(FORMS, dir, 'pages'), { recursive: true });
    fs.writeFileSync(path.join(FORMS, dir, 'form.json'), JSON.stringify({ name, startUrl, howToStart: '', pages: [] }, null, 2) + '\n');
    console.log(c.g(`Created forms/${dir}. Open each page of the form and press "p" to capture its fields.`));
    return loadForms().find((f) => f.dir === dir);
}

function pageMapFor(form, page) {
    const url = new URL(page.url());
    return form.pageMaps.find((m) => m.match?.path && url.pathname.toLowerCase().includes(m.match.path.toLowerCase())) ?? null;
}

// ---------- application ----------
async function pickApplication() {
    const search = usingDemo ? '' : await ask('Search application (name / number): ');
    const apps = await listApplications(search);
    if (!apps.length) { console.log(c.r('No applications found.')); return pickApplication(); }
    const app = await choose(`Applications${usingDemo ? ' (DEMO data)' : ''}`, apps, (a) => a.label);
    const data = await getApplication(app.id);
    if (!data) throw new Error('Application data not found');
    return { label: app.label, data };
}

// ---------- results ----------
function printResult(res) {
    console.log('');
    const all = [...res.fixed, ...res.rows];
    for (const r of all) {
        const line = `${r.ok ? '✅' : '❌'} ${r.label.padEnd(42)} ${String(r.expected ?? '').padEnd(24)} ${r.ok ? '' : `→ on page: "${r.actual ?? ''}"  ${r.note}`}`;
        console.log(r.ok ? line : c.r(line));
    }
    res.ruleErrors.forEach((e) => console.log(c.r(`❌ ${e}`)));
    if (res.unknown.length) console.log(c.r(`❌ Fields on the page the map doesn't know: ${res.unknown.join(', ')}`));
    const bad = all.filter((r) => !r.ok).length + res.ruleErrors.length + res.unknown.length;
    console.log(res.verified
        ? c.g(c.b(`\n✅ ${res.page}: all ${all.length} fields verified. Check the page, then click Save yourself.`))
        : c.r(c.b(`\n❌ ${res.page}: ${bad} problem(s). Do NOT save. Fix them (or the data) and press "c" to check again.`)));
}

// ---------- main ----------
async function main() {
    console.log(c.b('\nCloudTravel Form Filler') + (usingDemo ? c.y('  (demo data – set API_URL in .env for real data)') : ''));
    const forms = loadForms();
    let form = await choose('Which website form?', forms, (f) => `${f.name}  [${f.pageMaps.length} page(s) mapped]`, '+ New website (create a new map)');
    if (!form) form = await newForm();

    let app = await pickApplication();

    const context = await chromium.launchPersistentContext(path.join(ROOT, '.browser-profile'), {
        channel: 'chrome', headless: false, viewport: null, args: ['--start-maximized'],
    });
    // Site popups: shown here, answered by the person (never auto-answered)
    context.on('page', watchDialogs);
    context.pages().forEach(watchDialogs);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(form.startUrl);
    console.log(c.y(`\nChrome is open. ${form.howToStart || 'Open the form page.'}`));

    for (;;) {
        console.log(`\n${c.b('Commands:')} f = fill page · c = check only · p = capture page fields · a = change application · q = quit   [${app.label}]`);
        const cmd = (await ask('> ')).toLowerCase();
        if (cmd === 'q') break;
        if (cmd === 'a') { app = await pickApplication(); continue; }

        const current = context.pages().filter((p) => !p.isClosed()).at(-1);
        try {
            if (cmd === 'p') {
                const cap = await current.evaluate(captureFields);
                const name = slug(cap.formAction || cap.path.split('/').filter(Boolean).pop() || 'page');
                const file = path.join(FORMS, form.dir, 'drafts', `${name}.json`);
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, JSON.stringify({ page: cap.title, match: { path: cap.path }, capturedFrom: cap.url, fields: cap.fields, ignore: [], rules: [] }, null, 2) + '\n');
                console.log(c.g(`Captured ${cap.fields.length} fields → forms/${form.dir}/drafts/${name}.json`));
                console.log('Next: fill each field\'s "data" (the CloudTravel field), move the file to pages/, and add it to form.json "pages".');
                continue;
            }
            if (cmd === 'f' || cmd === 'c') {
                const map = pageMapFor(form, current);
                if (!map) { console.log(c.y(`This page (${new URL(current.url()).pathname}) has no map yet. Press "p" to capture it.`)); continue; }
                const res = await current.evaluate(ivfEngine, { map, data: app.data, fill: cmd === 'f' });
                printResult(res);
                await current.evaluate(renderPanel, { result: res, applicant: app.label });
            }
        } catch (e) {
            console.log(c.r(`Error: ${e.message.split('\n')[0]}`));
        }
    }
    await context.close();
    rl.close();
}

function watchDialogs(p) {
    p.on('dialog', async (d) => {
        console.log(c.y(`\n⚠ The website shows a popup (${d.type()}):\n  "${d.message()}"`));
        if (d.type() === 'alert') { await d.accept(); console.log('  (closed)'); return; }
        const a = (await ask('  Answer OK? (y = OK / n = Cancel): ')).toLowerCase();
        a === 'y' ? await d.accept() : await d.dismiss();
    });
}

main().catch((e) => { console.error(c.r(e.stack || e.message)); process.exit(1); });
