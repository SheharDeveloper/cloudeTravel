/**
 * Functions that run INSIDE the web page (page.evaluate): self-contained,
 * no imports or outside variables.
 */

/** Shows the ✅ / ❌ result panel at the top right of the page. */
export function renderPanel({ result, applicant }) {
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let host = document.getElementById('ctf-panel-host');
    if (!host) {
        host = document.createElement('div');
        host.id = 'ctf-panel-host';
        host.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;';
        host.attachShadow({ mode: 'open' });
        document.documentElement.appendChild(host);
    }
    const bad = result.rows.filter((r) => !r.ok).length + result.fixed.filter((r) => !r.ok).length + result.ruleErrors.length + result.unknown.length;
    const row = (r) => `<tr class="${r.ok ? 'ok' : 'bad'}"><td>${r.ok ? '✅' : '❌'}</td><td>${esc(r.label)}</td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td>${esc(r.note)}</td></tr>`;
    host.shadowRoot.innerHTML = `
    <style>
        .box{width:540px;max-height:85vh;overflow:auto;background:#fff;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#222}
        .head{padding:12px 14px;color:#fff;display:flex;justify-content:space-between;align-items:center}
        .head.ok{background:#198754}.head.bad{background:#dc3545}
        .sub{padding:8px 14px;background:#f6f6f9;border-bottom:1px solid #eee;font-size:12px}
        table{width:100%;border-collapse:collapse} td{padding:5px 8px;border-bottom:1px solid #f0f0f0;vertical-align:top}
        tr.bad td{background:#fff3f3} th{text-align:left;padding:6px 8px;background:#fafafa;font-size:11px;color:#666;text-transform:uppercase}
        .list{padding:8px 14px 8px 30px;margin:0;color:#b02a37}
        .foot{padding:10px 14px;font-size:12px;color:#555}
        button{background:transparent;border:0;color:#fff;font-size:18px;cursor:pointer}
    </style>
    <div class="box">
        <div class="head ${result.verified ? 'ok' : 'bad'}"><b>${result.verified ? '✅ Page verified – all fields correct' : `❌ ${bad} problem(s) – do NOT save`}</b><button id="x" title="Close">×</button></div>
        <div class="sub">${esc(result.page)} · ${esc(applicant)} · checked ${esc(result.checkedAt)}</div>
        ${result.ruleErrors.length ? `<ul class="list">${result.ruleErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
        ${result.unknown.length ? `<ul class="list"><li>Fields on the site this map doesn't know (the form may have changed): ${esc(result.unknown.join(', '))}</li></ul>` : ''}
        <table><tr><th></th><th>Field</th><th>CloudTravel</th><th>On page</th><th>Note</th></tr>${result.fixed.map(row).join('')}${result.rows.map(row).join('')}</table>
        <div class="foot">Filled only. Check the page, then click <b>Save</b> yourself.</div>
    </div>`;
    host.shadowRoot.getElementById('x').onclick = () => host.remove();
}

/**
 * Reads every field on the current page, for building a new page map:
 * id / name, a best-effort label, type, max length, required (*), options.
 */
export function captureFields() {
    const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[:*]+\s*$/, '').trim();
    const labelFor = (el) => {
        if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return l.innerText; }
        if (el.closest('label')) return el.closest('label').innerText;
        if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
        const row = el.closest('tr');
        if (row) { const cells = Array.from(row.querySelectorAll('td,th')).map((c) => c.innerText.trim()).filter(Boolean); if (cells[0]) return cells[0]; }
        const prev = el.parentElement?.previousElementSibling;
        if (prev && prev.innerText) return prev.innerText;
        return el.placeholder || el.name || el.id;
    };
    const seenRadio = new Set();
    const fields = [];
    for (const el of document.querySelectorAll('form input, form select, form textarea')) {
        if (['hidden', 'submit', 'button', 'image', 'reset'].includes(el.type)) continue;
        const rawLabel = labelFor(el);
        const base = {
            label: clean(rawLabel),
            required: /\*/.test(rawLabel || '') || el.required,
            visibleNow: el.offsetParent !== null,
            siteEvent: (el.getAttribute('onchange') || el.getAttribute('onclick') || '').slice(0, 80) || undefined,
        };
        if (el.type === 'radio') {
            if (seenRadio.has(el.name)) continue;
            seenRadio.add(el.name);
            const opts = Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)).map((r) => r.value);
            fields.push({ name: el.name, type: 'radio', ...base, options: opts, data: '' });
        } else if (el.tagName === 'SELECT') {
            const opts = Array.from(el.options).filter((o) => o.value !== '').map((o) => `${o.value} = ${o.text.trim()}`);
            fields.push({ id: el.id, type: 'select', ...base, options: opts.length > 60 ? `${opts.length} options (e.g. ${opts.slice(0, 3).join(' | ')})` : opts, data: '' });
        } else {
            const looksDate = /DD\/MM\/YYYY|date/i.test(`${el.id} ${el.name} ${rawLabel}`);
            fields.push({ id: el.id, type: el.type === 'checkbox' ? 'checkbox' : looksDate ? 'date' : 'text', ...base, max: el.maxLength > 0 ? el.maxLength : undefined, data: '' });
        }
    }
    return { url: location.href, path: location.pathname, formAction: document.querySelector('form')?.getAttribute('action') || null, title: document.title, fields };
}
