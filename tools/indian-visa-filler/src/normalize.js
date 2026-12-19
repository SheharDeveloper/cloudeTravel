/**
 * Strict, deterministic value conversion. Nothing here guesses:
 * a value either converts exactly or returns an error, and the field is then
 * stopped and shown in red for a person to fix.
 */
(function () {
    const ok = (value) => ({ ok: true, value });
    const fail = (error) => ({ ok: false, error });
    const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';

    // Known alternative spellings -> the site's country code. Add to this list;
    // never replace it with fuzzy matching.
    const COUNTRY_ALIASES = {
        'UK': 'GBR', 'U.K.': 'GBR', 'GREAT BRITAIN': 'GBR', 'BRITAIN': 'GBR', 'ENGLAND': 'GBR',
        'SCOTLAND': 'GBR', 'WALES': 'GBR', 'NORTHERN IRELAND': 'GBR',
        'USA': 'USA', 'U.S.A.': 'USA', 'US': 'USA', 'UNITED STATES': 'USA', 'AMERICA': 'USA',
        'UAE': 'ARE', 'U.A.E.': 'ARE',
        'CHINA': 'CHN', 'SOUTH KOREA': 'KOR', 'KOREA': 'KOR', 'RUSSIA': 'RUS',
        'HONG KONG': 'HKG', 'MACAU': 'MAC', 'MACAO': 'MAC', 'SYRIA': 'SYR',
        'IVORY COAST': 'CIV', 'CZECHIA': 'CZE', 'NORTH MACEDONIA': 'MKD', 'MACEDONIA': 'MKD',
    };

    const GENDER = { M: 'M', MALE: 'M', F: 'F', FEMALE: 'F', X: 'X', TRANSGENDER: 'X', OTHER: 'X' };

    /** Text: trimmed, single spaces, UPPER CASE (the site stores capitals). */
    function text(v, { required = true, max = 255 } = {}) {
        if (isEmpty(v)) return required ? fail('Missing') : ok('');
        const s = String(v).trim().replace(/\s+/g, ' ').toUpperCase();
        if (s.length > max) return fail(`Too long (${s.length}/${max})`);
        return ok(s);
    }

    /** Date -> DD/MM/YYYY. Accepts YYYY-MM-DD (API format) or DD/MM/YYYY only. */
    function date(v, { required = true } = {}) {
        if (isEmpty(v)) return required ? fail('Missing') : ok('');
        const s = String(v).trim();
        let d, m, y;
        let r = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
        if (r) [, y, m, d] = r;
        else if ((r = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [, d, m, y] = r;
        else return fail(`Unknown date format "${s}" (use YYYY-MM-DD)`);
        const dt = new Date(Date.UTC(+y, +m - 1, +d));
        if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +m - 1 || dt.getUTCDate() !== +d) {
            return fail(`Not a real date "${s}"`);
        }
        return ok(`${d}/${m}/${y}`);
    }

    /** DD/MM/YYYY -> Date (UTC), for rule checks. */
    function toDate(ddmmyyyy) {
        const [d, m, y] = ddmmyyyy.split('/').map(Number);
        return new Date(Date.UTC(y, m - 1, d));
    }

    function gender(v) {
        if (isEmpty(v)) return fail('Missing');
        const g = GENDER[String(v).trim().toUpperCase()];
        return g ? ok(g) : fail(`Unknown gender "${v}"`);
    }

    /** Country -> site code: exact code, exact name from the dropdown, or a listed alias. */
    function country(v, selectEl, { required = true } = {}) {
        if (isEmpty(v)) return required ? fail('Missing') : ok('');
        const s = String(v).trim().toUpperCase();
        const alias = COUNTRY_ALIASES[s];
        return option(alias ?? s, selectEl);
    }

    /**
     * Dropdown: the value must equal an option's value or its exact visible text
     * (case-insensitive). Anything else is an error, never a "closest match".
     */
    function option(v, selectEl, { required = true } = {}) {
        if (isEmpty(v)) return required ? fail('Missing') : ok('');
        if (!selectEl) return fail('Field not found on page');
        const s = String(v).trim().toUpperCase();
        const opts = Array.from(selectEl.options).filter((o) => o.value !== '');
        const hit = opts.find((o) => o.value.toUpperCase() === s)
            ?? opts.find((o) => o.text.trim().toUpperCase() === s);
        return hit ? ok(hit.value) : fail(`"${v}" is not an option on the site`);
    }

    window.IVF = window.IVF || {};
    window.IVF.normalize = { text, date, toDate, gender, country, option, ok, fail, isEmpty };
})();
