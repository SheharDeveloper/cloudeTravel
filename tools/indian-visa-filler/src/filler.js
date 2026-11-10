/**
 * Fill + verify. Steps:
 *   1. Convert every value strictly (normalize.js). Errors are kept, not guessed.
 *   2. Check the business rules.
 *   3. Fill the valid values, in page order, firing the site's own events.
 *   4. Read every field back from the page and compare with what was expected.
 *   5. Look for fields on the page that this tool doesn't know (the site changed).
 * The page is "verified" only when every check passes. Nothing is ever saved
 * or submitted here: no Save / Continue / Submit button is touched.
 */
(function () {
    const N = window.IVF.normalize;
    const tick = () => new Promise((r) => setTimeout(r, 60));
    const isVisible = (el) => !!el && el.offsetParent !== null;

    function elementFor(field) {
        if (field.type === 'radio') return document.querySelector(`input[type="radio"][name="${field.name}"]`);
        return document.getElementById(field.id);
    }

    function fire(el, ...types) {
        types.forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
    }

    async function setField(field, value, applicant) {
        // Events to fire: some site handlers open a confirm() popup, so those
        // fields fire only safe events (e.g. just 'blur' for the site's validation)
        const events = typeof field.events === 'function' ? field.events(value, applicant) : field.events;
        if (field.type === 'radio') {
            const radio = document.querySelector(`input[type="radio"][name="${field.name}"][value="${value}"]`);
            if (!radio) throw new Error(`Option "${value}" not found`);
            if (!radio.checked) radio.click();
        } else {
            const el = document.getElementById(field.id);
            if (!el) throw new Error('Field not found on page');
            if (field.type === 'checkbox') {
                if (el.checked !== !!value) el.click();
            } else if (field.type === 'select') {
                el.value = value;
                fire(el, ...(events ?? ['change', 'blur']));
            } else {
                el.focus();
                el.value = value;
                fire(el, ...(events ?? ['input', 'change', 'keyup', 'blur']));
            }
        }
        await tick(); // let the site reveal / hide dependent fields
    }

    function readField(field) {
        if (field.type === 'radio') {
            return document.querySelector(`input[type="radio"][name="${field.name}"]:checked`)?.value ?? '';
        }
        const el = document.getElementById(field.id);
        if (!el) return null;
        if (field.type === 'checkbox') return el.checked;
        return String(el.value ?? '').trim().toUpperCase();
    }

    const show = (v) => (v === true ? 'Yes' : v === false ? 'No' : v ?? '');

    async function run(page, applicant, { fill = true } = {}) {
        const plan = [];
        const values = {};
        for (const field of page.fields) {
            const active = field.when ? !!field.when(applicant) : true;
            const res = active ? field.value(applicant) : null;
            if (res?.ok) values[field.id] = res.value;
            plan.push({ field, active, res });
        }
        const ruleErrors = page.rules ? page.rules(applicant, values) : [];

        // Fill (only valid, active fields)
        if (fill) {
            for (const p of plan) {
                if (!p.active || !p.res.ok) continue;
                // A declaration the site asks a person to confirm: never set by the tool
                if (p.field.manual?.(p.res.value, applicant)) continue;
                try {
                    await setField(p.field, p.res.value, applicant);
                } catch (e) {
                    p.res = N.fail(e.message);
                }
            }
            await tick();
        }

        // Read back and compare
        const rows = [];
        for (const p of plan) {
            const { field } = p;
            if (!p.active) {
                // A field that shouldn't apply must not be filled / shown
                const el = elementFor(field);
                if (field.type !== 'radio' && isVisible(el) && readField(field)) {
                    rows.push({ label: field.label, ok: false, expected: '(not needed)', actual: show(readField(field)), note: 'Should be empty' });
                }
                continue;
            }
            if (!p.res.ok) {
                rows.push({ label: field.label, ok: false, expected: '', actual: show(readField(field)), note: p.res.error });
                continue;
            }
            const el = elementFor(field);
            const actual = readField(field);
            const expected = field.type === 'checkbox' ? !!p.res.value : String(p.res.value).toUpperCase();
            let ok = actual === expected;
            let note = ok ? '' : (p.field.manual?.(p.res.value, applicant) ? 'Select this yourself (the site asks you to confirm)' : 'Value on page differs');
            if (ok && field.type !== 'checkbox' && field.type !== 'radio' && !isVisible(el)) {
                ok = false;
                note = 'Field is hidden on the site';
            }
            if (field.type === 'select' && ok) {
                // Show the option text so a person can read it
                rows.push({ label: field.label, ok, expected: el.selectedOptions[0]?.text.trim(), actual: el.selectedOptions[0]?.text.trim(), note });
                continue;
            }
            rows.push({ label: field.label, ok, expected: show(expected), actual: show(actual), note });
        }

        const fixed = page.fixedChecks ? page.fixedChecks(applicant) : [];

        // Fields on the page this tool doesn't know about = the site changed
        const known = new Set([...page.fields.filter((f) => f.type !== 'radio').map((f) => f.id), ...(page.ignored ?? [])]);
        const knownRadio = new Set(page.fields.filter((f) => f.type === 'radio').map((f) => f.name));
        const unknown = Array.from(document.querySelectorAll('form input, form select, form textarea'))
            .filter((el) => isVisible(el) && !['hidden', 'submit', 'button', 'image', 'reset'].includes(el.type))
            .filter((el) => (el.type === 'radio' ? !knownRadio.has(el.name) : !known.has(el.id)))
            .map((el) => el.id || el.name);

        const verified = rows.every((r) => r.ok) && fixed.every((r) => r.ok) && ruleErrors.length === 0 && unknown.length === 0;
        return { page: page.title, rows, fixed, ruleErrors, unknown, verified, checkedAt: new Date().toLocaleTimeString() };
    }

    function currentPage() {
        return (window.IVF.pages || []).find((p) => p.matches()) ?? null;
    }

    window.IVF.filler = { run, currentPage };
})();
