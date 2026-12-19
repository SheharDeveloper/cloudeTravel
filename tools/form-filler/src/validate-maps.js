/** `npm run validate`: checks every form map for mistakes before use. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './data.js';

const TYPES = ['text', 'date', 'select', 'country', 'checkbox', 'radio'];
const RULES = ['after', 'notFuture', 'minMonthsAhead', 'pattern', 'requires'];
let problems = 0;
const bad = (where, msg) => { problems++; console.log(`❌ ${where}: ${msg}`); };

const sample = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'demo-applications.json'), 'utf8'))[0].data;
const has = (p) => p.split('.').reduce((o, k) => (o && typeof o === 'object' && k in o ? o[k] : undefined), sample) !== undefined;

for (const dir of fs.readdirSync(path.join(ROOT, 'forms'))) {
    const formFile = path.join(ROOT, 'forms', dir, 'form.json');
    if (!fs.existsSync(formFile)) continue;
    const form = JSON.parse(fs.readFileSync(formFile, 'utf8'));
    if (!form.startUrl) bad(dir, 'form.json has no startUrl');
    for (const p of form.pages || []) {
        const where = `${dir}/${p}`;
        const file = path.join(ROOT, 'forms', dir, p);
        if (!fs.existsSync(file)) { bad(where, 'file missing'); continue; }
        let map;
        try { map = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { bad(where, `invalid JSON: ${e.message}`); continue; }
        if (!map.match?.path) bad(where, 'no match.path');
        const keys = new Set();
        for (const f of map.fields || []) {
            const k = f.id || f.name;
            if (!k) { bad(where, `a field has no id/name (${f.label})`); continue; }
            if (keys.has(k)) bad(where, `duplicate field ${k}`);
            keys.add(k);
            if (!TYPES.includes(f.type)) bad(where, `${k}: unknown type "${f.type}"`);
            if (f.type === 'radio' && !f.name) bad(where, `${k}: radio needs "name"`);
            if (!f.data && !f.choose && !f.sources) bad(where, `${k}: no "data", "choose" or "sources"`);
            if (f.data && !has(f.data) && f.required !== false && !f.when) console.log(`⚠ ${where}: ${k}: "${f.data}" not in the demo data (check the spelling)`);
        }
        for (const r of map.rules || []) {
            if (!RULES.includes(r.rule)) bad(where, `unknown rule "${r.rule}"`);
            if (!keys.has(r.field)) bad(where, `rule uses unknown field "${r.field}"`);
            if (r.other && !keys.has(r.other)) bad(where, `rule uses unknown field "${r.other}"`);
        }
        console.log(`✔ ${where}: ${(map.fields || []).length} fields`);
    }
}
console.log(problems ? `\n${problems} problem(s).` : '\nAll maps OK.');
process.exit(problems ? 1 : 0);
