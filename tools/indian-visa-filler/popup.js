const $ = (id) => document.getElementById(id);
let settings = { baseUrl: '', token: '', demo: false };
let tab = null;
let pageSupported = false;

const say = (el, text, cls = '') => { el.textContent = text; el.className = `msg ${cls}`; };

async function loadSettings() {
    const s = await chrome.storage.local.get(['baseUrl', 'token', 'demo']);
    settings = { baseUrl: s.baseUrl || '', token: s.token || '', demo: !!s.demo };
    $('baseUrl').value = settings.baseUrl;
    $('token').value = settings.token;
    $('demo').checked = settings.demo;
}

$('toggleSettings').onclick = () => {
    $('settings').classList.toggle('hidden');
    $('work').classList.toggle('hidden');
};

$('saveSettings').onclick = async () => {
    const baseUrl = $('baseUrl').value.trim();
    const demo = $('demo').checked;
    if (!demo) {
        let origin;
        try { origin = new URL(baseUrl).origin; } catch { return say($('settingsMsg'), 'Enter a valid API URL.', 'err'); }
        // Ask Chrome for access to the API's site (only that site)
        const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
        if (!granted) return say($('settingsMsg'), 'Access to the API site was not allowed.', 'err');
    }
    await chrome.storage.local.set({ baseUrl, token: $('token').value, demo });
    await loadSettings();
    say($('settingsMsg'), 'Saved.', 'good');
    search();
};

async function search() {
    const list = $('list');
    list.innerHTML = '';
    updateButtons();
    if (!settings.demo && (!settings.baseUrl || !settings.token)) {
        return say($('msg'), 'Open Settings and add the API URL and token (or tick demo data).', 'err');
    }
    try {
        const apps = await IVF_API.listApplications(settings, $('search').value);
        apps.forEach((a) => list.add(new Option(a.label, a.id)));
        say($('msg'), apps.length ? '' : 'No applications found.');
    } catch (e) {
        say($('msg'), e.message, 'err');
    }
}

let timer;
$('search').oninput = () => { clearTimeout(timer); timer = setTimeout(search, 300); };
$('list').onchange = updateButtons;

function updateButtons() {
    const ready = pageSupported && !!$('list').value;
    $('fill').disabled = !ready;
    $('check').disabled = !ready;
}

async function send(type) {
    const id = $('list').value;
    const label = $('list').selectedOptions[0]?.text ?? '';
    $('fill').disabled = $('check').disabled = true;
    say($('msg'), type === 'IVF_FILL' ? 'Filling…' : 'Checking…');
    try {
        const applicant = await IVF_API.getApplicant(settings, id);
        const res = await chrome.tabs.sendMessage(tab.id, { type, applicant, label });
        if (!res?.ok) say($('msg'), res?.error || 'Failed.', 'err');
        else if (res.verified) say($('msg'), `✅ ${res.page}: all fields verified. Check the page, then click Save yourself.`, 'good');
        else say($('msg'), `❌ ${res.page}: problems found – see the panel on the page. Do not save.`, 'err');
        // Show the form (if it's another tab) so the person sees the result panel
        if (res?.ok && !tab.active) {
            await chrome.tabs.update(tab.id, { active: true });
            await chrome.windows.update(tab.windowId, { focused: true });
        }
    } catch (e) {
        say($('msg'), e.message, 'err');
    } finally {
        updateButtons();
    }
}

/**
 * Talk to the page; if the extension's scripts aren't in it yet (the page was
 * open before the extension was installed / updated), load them now, so the
 * person never has to reload the form (the site may lose the form on reload).
 */
async function ping(tabId) {
    try {
        return await chrome.tabs.sendMessage(tabId, { type: 'IVF_PING' });
    } catch {
        const files = chrome.runtime.getManifest().content_scripts[0].js;
        await chrome.scripting.executeScript({ target: { tabId }, files });
        return await chrome.tabs.sendMessage(tabId, { type: 'IVF_PING' });
    }
}

$('fill').onclick = () => send('IVF_FILL');
$('check').onclick = () => send('IVF_CHECK');

(async function init() {
    await loadSettings();
    const info = $('pageInfo');
    // The visa form tab: the active tab if it's the form, otherwise any open form tab
    const VISA = 'https://indianvisaonline.gov.in/visa/*';
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    const visaTabs = await chrome.tabs.query({ url: VISA });
    tab = visaTabs.find((t) => t.id === active?.id) ?? visaTabs.find((t) => t.active) ?? visaTabs[0] ?? null;

    if (!tab) {
        info.textContent = 'No Indian visa form is open. Open indianvisaonline.gov.in, enter the CAPTCHA and open the form, then click this icon again.';
    } else {
        try {
            const res = await ping(tab.id);
            pageSupported = !!res?.page;
            const where = tab.id !== active?.id ? ' (in another tab — it opens after filling)' : '';
            info.textContent = pageSupported ? `Page: ${res.page}${where}` : 'This page of the form is not supported yet.';
        } catch (e) {
            info.textContent = `Could not reach the visa page: ${e.message}`;
        }
    }
    search();
})();
