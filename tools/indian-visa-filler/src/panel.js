/** The result panel shown on the visa page (in a shadow root, so the site's CSS can't touch it). */
(function () {
    let host = null;

    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function render(result, applicantLabel, onRecheck) {
        if (!host) {
            host = document.createElement('div');
            host.id = 'ivf-panel-host';
            host.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;';
            host.attachShadow({ mode: 'open' });
            document.documentElement.appendChild(host);
        }
        const bad = result.rows.filter((r) => !r.ok).length + result.fixed.filter((r) => !r.ok).length + result.ruleErrors.length + result.unknown.length;
        const row = (r) => `<tr class="${r.ok ? 'ok' : 'bad'}">
            <td>${r.ok ? '✅' : '❌'}</td><td>${esc(r.label)}</td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td>${esc(r.note)}</td></tr>`;

        host.shadowRoot.innerHTML = `
        <style>
            .box{width:520px;max-height:85vh;overflow:auto;background:#fff;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#222}
            .head{padding:12px 14px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:8px}
            .head.ok{background:#198754}.head.bad{background:#dc3545}
            .head b{font-size:15px}
            .sub{padding:8px 14px;background:#f6f6f9;border-bottom:1px solid #eee;font-size:12px}
            table{width:100%;border-collapse:collapse}
            td{padding:5px 8px;border-bottom:1px solid #f0f0f0;vertical-align:top}
            tr.bad td{background:#fff3f3}
            th{text-align:left;padding:6px 8px;background:#fafafa;font-size:11px;color:#666;text-transform:uppercase}
            .list{padding:8px 14px;margin:0;color:#b02a37}
            .foot{padding:10px 14px;display:flex;gap:8px;justify-content:space-between;align-items:center;font-size:12px;color:#555}
            button{border:0;border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit}
            .btn{background:#4b2aad;color:#fff}.x{background:transparent;color:#fff;font-size:18px;padding:0 4px}
        </style>
        <div class="box">
            <div class="head ${result.verified ? 'ok' : 'bad'}">
                <b>${result.verified ? '✅ Page verified – all fields correct' : `❌ ${bad} problem(s) – do NOT save`}</b>
                <button class="x" id="close" title="Close">×</button>
            </div>
            <div class="sub">${esc(result.page)} · ${esc(applicantLabel)} · checked ${esc(result.checkedAt)}</div>
            ${result.ruleErrors.length ? `<ul class="list">${result.ruleErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
            ${result.unknown.length ? `<ul class="list"><li>Fields on the site this tool doesn't know (the form may have changed): ${esc(result.unknown.join(', '))}</li></ul>` : ''}
            <table>
                <tr><th></th><th>Field</th><th>CloudTravel</th><th>On page</th><th>Note</th></tr>
                ${result.fixed.map(row).join('')}
                ${result.rows.map(row).join('')}
            </table>
            <div class="foot">
                <span>Filled only. Check the page, then click <b>Save</b> yourself.</span>
                <button class="btn" id="recheck">Check again</button>
            </div>
        </div>`;
        host.shadowRoot.getElementById('close').onclick = () => { host.remove(); host = null; };
        host.shadowRoot.getElementById('recheck').onclick = onRecheck;
    }

    window.IVF.panel = { render };
})();
