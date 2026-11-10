/** Receives "fill" / "check" from the popup and runs them on this page. */
(function () {
    const { filler, panel } = window.IVF;
    let last = null; // { applicant, label } for "Check again"

    async function go(applicant, label, fill) {
        const page = filler.currentPage();
        if (!page) return { ok: false, error: 'This page of the visa form is not supported yet.' };
        last = { applicant, label };
        const result = await filler.run(page, applicant, { fill });
        // "Check again" only reads: it re-verifies after a person edits the page
        panel.render(result, label, () => go(last.applicant, last.label, false));
        return { ok: true, verified: result.verified, page: result.page };
    }

    // Loaded again (e.g. after the extension was updated): replace the old listener,
    // so one click never fills the page twice
    if (window.__ivfListener) {
        try { chrome.runtime.onMessage.removeListener(window.__ivfListener); } catch { /* old context gone */ }
    }
    window.__ivfListener = (msg, _sender, reply) => {
        if (msg?.type === 'IVF_PING') {
            const page = filler.currentPage();
            reply({ ok: true, page: page?.title ?? null });
            return false;
        }
        if (msg?.type === 'IVF_FILL' || msg?.type === 'IVF_CHECK') {
            go(msg.applicant, msg.label, msg.type === 'IVF_FILL')
                .then(reply)
                .catch((e) => reply({ ok: false, error: e.message }));
            return true; // async reply
        }
        return false;
    };
    chrome.runtime.onMessage.addListener(window.__ivfListener);
})();
