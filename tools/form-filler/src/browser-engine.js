/**
 * The fill + check engine. It runs INSIDE the visa page (page.evaluate), so it
 * must be one self-contained function: no imports, no outside variables.
 *
 * Input:  { map, data, fill }   map = one page map (forms/<site>/pages/*.json)
 * Output: { rows, fixed, ruleErrors, unknown, verified }
 *
 * Rules that keep it safe:
 *  - Values convert strictly (exact dropdown option, real date…) or the field
 *    is marked ❌. Nothing is guessed.
 *  - Every field is read back from the page after filling and compared.
 *  - Fields on the page that the map doesn't know are reported (site changed).
 *  - It never clicks a Save / Continue / Submit button.
 */
export async function ivfEngine({ map, data, fill }) {
    // ---------- helpers ----------
    const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';
    const up = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    const ok = (value) => ({ ok: true, value });
    const fail = (error) => ({ ok: false, error });
    const tick = () => new Promise((r) => setTimeout(r, 60));
    const isVisible = (el) => !!el && el.offsetParent !== null;
    const get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);

    const COUNTRY_ALIASES = {
        'UK': 'GBR', 'U.K.': 'GBR', 'GREAT BRITAIN': 'GBR', 'BRITAIN': 'GBR', 'ENGLAND': 'GBR', 'SCOTLAND': 'GBR', 'WALES': 'GBR',
        'NORTHERN IRELAND': 'GBR', 'USA': 'USA', 'U.S.A.': 'USA', 'US': 'USA', 'UNITED STATES': 'USA', 'AMERICA': 'USA',
        'UAE': 'ARE', 'U.A.E.': 'ARE', 'CHINA': 'CHN', 'SOUTH KOREA': 'KOR', 'KOREA': 'KOR', 'RUSSIA': 'RUS',
        'HONG KONG': 'HKG', 'MACAU': 'MAC', 'SYRIA': 'SYR', 'IVORY COAST': 'CIV', 'CZECHIA': 'CZE', 'NORTH MACEDONIA': 'MKD',
        ...(map.countryAliases || {}),
    };

    /** A condition from the map: { data, eq | in | present | truthy | not }, { any: [...] }, { all: [...] } */
    function test(c) {
        if (!c) return true;
        if (c.any) return c.any.some(test);
        if (c.all) return c.all.every(test);
        const v = get(c.data);
        let r;
        if ('eq' in c) r = up(v) === up(c.eq);
        else if ('in' in c) r = c.in.map(up).includes(up(v));
        else if (c.present) r = !isEmpty(v);
        else if (c.truthy) r = v === true || ['YES', 'Y', 'TRUE', '1'].includes(up(v)) || (typeof v === 'object' && v !== null);
        else r = !isEmpty(v);
        return c.not ? !r : r;
    }

    /** The raw value for a field: "data" path, or the first matching "sources" entry. */
    function raw(f) {
        if (f.choose) {
            const hit = f.choose.find((o) => test(o.when));
            return hit ? hit.value : undefined;
        }
        let path = f.data;
        if (f.sources) path = (f.sources.find((s) => test(s.when)) || {}).data;
        let v = path ? get(path) : undefined;
        if (isEmpty(v) && 'default' in f) v = f.default;
        if (!isEmpty(v) && f.strip) v = String(v).replace(new RegExp(f.strip), '');
        return v;
    }

    function option(v, el, required) {
        if (isEmpty(v)) return required ? fail('Missing') : ok('');
        if (!el) return fail('Field not found on page');
        const s = up(v);
        const opts = Array.from(el.options).filter((o) => o.value !== '');
        const hit = opts.find((o) => up(o.value) === s) || opts.find((o) => up(o.text) === s);
        return hit ? ok(hit.value) : fail(`"${v}" is not an option on the site`);
    }

    function toDdMmYyyy(v) {
        const s = String(v).trim();
        let d, m, y, r;
        if ((r = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/))) [, y, m, d] = r;
        else if ((r = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [, d, m, y] = r;
        else return fail(`Unknown date format "${s}" (use YYYY-MM-DD)`);
        const dt = new Date(Date.UTC(+y, +m - 1, +d));
        if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +m - 1 || dt.getUTCDate() !== +d) return fail(`Not a real date "${s}"`);
        return ok(`${d}/${m}/${y}`);
    }
    const parseDate = (s) => { const [d, m, y] = s.split('/').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

    /** Converts a field's value strictly, by type. */
    function convert(f, el) {
        const required = f.required !== false;
        const v = raw(f);
        switch (f.type) {
            case 'checkbox': return ok(!!v);
            case 'radio': return isEmpty(v) ? (required ? fail('Missing') : ok('')) : ok(up(v));
            case 'date':
                if (isEmpty(v)) return required ? fail('Missing') : ok('');
                return toDdMmYyyy(v);
            case 'country': {
                if (isEmpty(v)) return required ? fail('Missing') : ok('');
                return option(COUNTRY_ALIASES[up(v)] ?? v, el, required);
            }
            case 'select': {
                if (isEmpty(v)) return required ? fail('Missing') : ok('');
                const mapped = f.map ? f.map[up(v)] : v;
                if (f.map && mapped === undefined) return fail(`Unknown value "${v}"`);
                return option(mapped, el, required);
            }
            default: { // text
                if (isEmpty(v)) return required ? fail('Missing') : ok('');
                const s = f.keepCase ? String(v).trim().replace(/\s+/g, ' ') : up(v);
                if (f.max && s.length > f.max) return fail(`Too long (${s.length}/${f.max})`);
                if (f.pattern && !new RegExp(f.pattern).test(s)) return fail(f.patternMessage || `Not allowed: "${s}"`);
                return ok(s);
            }
        }
    }

    const elFor = (f) => (f.type === 'radio' ? document.querySelector(`input[type="radio"][name="${f.name}"]`) : document.getElementById(f.id));
    const fire = (el, types) => types.forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));

    async function set(f, value) {
        if (f.type === 'radio') {
            const r = Array.from(document.querySelectorAll(`input[type="radio"][name="${f.name}"]`)).find((x) => up(x.value) === value);
            if (!r) throw new Error(`Option "${value}" not found`);
            if (!r.checked) r.click();
        } else {
            const el = document.getElementById(f.id);
            if (!el) throw new Error('Field not found on page');
            const events = f.eventsWhen ? (f.eventsWhen.find((e) => e.value === value) || {}).events : undefined;
            if (f.type === 'checkbox') {
                if (el.checked !== !!value) el.click();
            } else if (el.tagName === 'SELECT') {
                el.value = value;
                fire(el, events || f.events || ['change', 'blur']);
            } else {
                el.focus();
                el.value = value;
                fire(el, events || f.events || ['input', 'change', 'keyup', 'blur']);
            }
        }
        await tick();
    }

    function read(f) {
        if (f.type === 'radio') {
            const r = document.querySelector(`input[type="radio"][name="${f.name}"]:checked`);
            return r ? up(r.value) : '';
        }
        const el = document.getElementById(f.id);
        if (!el) return null;
        if (f.type === 'checkbox') return el.checked;
        return up(el.value);
    }

    const show = (v) => (v === true ? 'Yes' : v === false ? 'No' : v ?? '');
    const key = (f) => f.id || f.name;
    const isManual = (f, v) => Array.isArray(f.manualFor) && f.manualFor.map(up).includes(up(v));

    // ---------- 1. plan ----------
    const plan = map.fields.map((f) => {
        const active = test(f.when);
        return { f, active, res: active ? convert(f, elFor(f)) : null };
    });
    const values = Object.fromEntries(plan.filter((p) => p.active && p.res.ok).map((p) => [key(p.f), p.res.value]));

    // ---------- 2. fill ----------
    if (fill) {
        for (const p of plan) {
            if (!p.active || !p.res.ok || isManual(p.f, p.res.value)) continue;
            try { await set(p.f, p.res.value); } catch (e) { p.res = fail(e.message); }
        }
        await tick();
    }

    // ---------- 3. read back + compare ----------
    const rows = [];
    for (const p of plan) {
        const { f } = p;
        const label = f.label || key(f);
        if (!p.active) {
            const el = elFor(f);
            if (f.type !== 'radio' && f.type !== 'checkbox' && isVisible(el) && read(f)) {
                rows.push({ label, ok: false, expected: '(not needed)', actual: show(read(f)), note: 'Should be empty' });
            }
            continue;
        }
        if (!p.res.ok) { rows.push({ label, ok: false, expected: '', actual: show(read(f)), note: p.res.error }); continue; }
        const el = elFor(f);
        const expected = f.type === 'checkbox' ? p.res.value : up(p.res.value);
        const actual = read(f);
        let good = actual === expected;
        let note = good ? '' : (isManual(f, p.res.value) ? 'Select this yourself (the site asks you to confirm)' : 'Value on page differs');
        if (good && !['radio', 'checkbox'].includes(f.type) && !isVisible(el)) { good = false; note = 'Field is hidden on the site'; }
        const text = (v) => (el && el.tagName === 'SELECT' ? (Array.from(el.options).find((o) => up(o.value) === v) || {}).text?.trim() ?? v : show(v));
        rows.push({ label, ok: good, expected: text(expected), actual: text(actual), note });
    }

    // ---------- 4. fixed values (set at registration, shown as text) ----------
    const fixed = [];
    const pageText = up(document.body.innerText);
    for (const c of map.fixedChecks || []) {
        const v = get(c.data);
        let want;
        if (c.type === 'date') { const r = toDdMmYyyy(v ?? ''); if (!r.ok) { fixed.push({ label: c.label, ok: false, expected: v ?? '', actual: '', note: r.error }); continue; } want = r.value; }
        else if (c.type === 'country') {
            const r = option(COUNTRY_ALIASES[up(v)] ?? v, document.getElementById(c.optionsFrom), true);
            want = r.ok ? up(document.getElementById(c.optionsFrom).querySelector(`option[value="${r.value}"]`).text) : up(v);
        } else want = up(v);
        const found = !isEmpty(want) && pageText.includes(want);
        fixed.push({ label: c.label, ok: found, expected: want, actual: found ? want : 'different on site', note: found ? '' : 'Registered value differs (cannot be changed on this page)' });
    }

    // ---------- 5. rules ----------
    const ruleErrors = [];
    const today = new Date();
    for (const r of map.rules || []) {
        const a = values[r.field], b = r.other ? values[r.other] : undefined;
        if (r.rule === 'after' && a && b && parseDate(b) <= parseDate(a)) ruleErrors.push(r.message);
        if (r.rule === 'notFuture' && a && parseDate(a) > today) ruleErrors.push(r.message);
        if (r.rule === 'minMonthsAhead' && a && parseDate(a) < new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + r.months, today.getUTCDate()))) ruleErrors.push(r.message);
        if (r.rule === 'pattern' && a && !new RegExp(r.pattern).test(a)) ruleErrors.push(r.message);
        if (r.rule === 'requires' && a && !b) ruleErrors.push(r.message);
    }

    // ---------- 6. fields the map doesn't know ----------
    const known = new Set([...map.fields.filter((f) => f.type !== 'radio').map((f) => f.id), ...(map.ignore || [])]);
    const knownRadio = new Set(map.fields.filter((f) => f.type === 'radio').map((f) => f.name));
    const unknown = Array.from(document.querySelectorAll('form input, form select, form textarea'))
        .filter((el) => isVisible(el) && !['hidden', 'submit', 'button', 'image', 'reset'].includes(el.type))
        .filter((el) => (el.type === 'radio' ? !knownRadio.has(el.name) : !known.has(el.id)))
        .map((el) => el.id || el.name);

    const verified = rows.every((r) => r.ok) && fixed.every((r) => r.ok) && ruleErrors.length === 0 && unknown.length === 0;
    return { page: map.page, rows, fixed, ruleErrors, unknown, verified, checkedAt: new Date().toLocaleTimeString() };
}
