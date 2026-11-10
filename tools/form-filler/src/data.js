/**
 * Where application data comes from: the CloudTravel API, or the demo file.
 * Only this file knows the API. Settings come from .env (see .env.example).
 *
 * Expected API (until the real one is given):
 *   GET {API_URL}/applications?search=...  -> { data: [{ id, label }] }
 *   GET {API_URL}/applications/{id}        -> { data: { ...applicant } }
 *   Header: Authorization: Bearer {API_TOKEN}
 * The applicant shape is shown in data/demo-applications.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadEnv() {
    const file = path.join(ROOT, '.env');
    if (!fs.existsSync(file)) return {};
    return Object.fromEntries(
        fs.readFileSync(file, 'utf8').split(/\r?\n/)
            .map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && l.includes('='))
            .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
    );
}

const env = loadEnv();
export const usingDemo = !env.API_URL || env.USE_DEMO === '1';

async function api(p) {
    const res = await fetch(env.API_URL.replace(/\/+$/, '') + p, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${env.API_TOKEN || ''}` },
    });
    if (!res.ok) throw new Error(`API error ${res.status} for ${p}`);
    return res.json();
}

const demo = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'demo-applications.json'), 'utf8'));

export async function listApplications(search = '') {
    if (usingDemo) return demo().filter((a) => a.label.toLowerCase().includes(search.toLowerCase())).map(({ id, label }) => ({ id, label }));
    const json = await api(`/applications?search=${encodeURIComponent(search)}`);
    return (json.data ?? json).map((a) => ({ id: a.id, label: a.label }));
}

export async function getApplication(id) {
    if (usingDemo) return demo().find((a) => a.id === id)?.data ?? null;
    const json = await api(`/applications/${encodeURIComponent(id)}`);
    return json.data ?? json;
}

export { ROOT };
