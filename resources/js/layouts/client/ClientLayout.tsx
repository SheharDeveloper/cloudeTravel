import { useEffect, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import SidebarTopbarControls from '@/components/sidebar/SidebarTopbarControls';
import { applySidebarPrefs, type NavSection, type SidebarPrefs } from '@/lib/sidebarPrefs';

export interface PortalInfo {
    agencyName: string | null;
    logo: string | null;
    clientName: string | null;
    clientEmail: string | null;
}

const MENU = [
    { href: '/client/profile', label: 'My Profile', icon: 'fa fa-user', exact: true },
    { href: '/client/bookings', label: 'My Bookings', icon: 'fa fa-suitcase-rolling', exact: false },
    { href: '/client/invoices', label: 'Invoices', icon: 'fa fa-file-invoice', exact: false },
    { href: '/client/documents', label: 'My Documents', icon: 'fa fa-folder-open', exact: false },
    { href: '/client/settings', label: 'Profile Settings', icon: 'fa fa-user-cog', exact: false },
];
// The client arranges these from the top bar too (hidden ones are listed there)
const SECTIONS: NavSection[] = [
    { title: 'MY ACCOUNT', entries: MENU.map((m) => ({ key: m.href, type: 'link' as const, icon: m.icon, label: m.label, href: m.href, exact: m.exact })) },
];

// Below this width the sidebar slides over the page (hidden until the menu button)
const OVERLAY_BELOW = 1024;

// The dashboard theme reads these attributes from <body>
function applyBodyAttrs() {
    // The media query follows the device width; innerWidth grows on phones when
    // something on the page is wider than the screen
    const small = window.matchMedia(`(max-width: ${OVERLAY_BELOW - 0.02}px)`).matches;
    const attrs: Record<string, string> = {
        'data-theme-version': 'light',
        'data-bs-theme': 'light',
        'data-typography': 'poppins',
        'data-layout': 'vertical',
        'data-nav-headerbg': 'color_2',
        'data-headerbg': 'color_1',
        'data-sidebarbg': 'color_2',
        'data-sidebar-style': small ? 'overlay' : 'full',
        'data-sidebar-position': 'fixed',
        'data-header-position': 'fixed',
        'data-container': 'wide',
        'data-primary': 'color_3',
        direction: 'ltr',
    };
    Object.entries(attrs).forEach(([k, v]) => document.body.setAttribute(k, v));
}

/**
 * The signed-in client's pages: the agency dashboard's look (sidebar, top
 * bar), with the agency's logo and name, and the client's own menu.
 */
export default function ClientLayout({ title, children }: { title: string; children: React.ReactNode }) {
    const { portal, flash, sidebarPrefs } = usePage().props as unknown as { portal: PortalInfo; flash?: { success?: string | null }; sidebarPrefs?: SidebarPrefs };
    const visible = applySidebarPrefs(SECTIONS, sidebarPrefs).visible;
    const url = usePage().url;
    // The hamburger folds the sidebar (the theme's "menu-toggle")
    const [folded, setFolded] = useState(false);

    useEffect(() => {
        applyBodyAttrs();
        window.addEventListener('resize', applyBodyAttrs);
        return () => window.removeEventListener('resize', applyBodyAttrs);
    }, []);

    // On phones each table row shows as a card: every cell is labelled with its
    // column heading (data-label). Tabs and refreshed lists add tables later, so watch.
    const contentRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const root = contentRef.current;
        if (!root) return;
        const label = () => {
            root.querySelectorAll<HTMLTableElement>('table.table:not(.no-stack)').forEach((table) => {
                const heads = [...table.querySelectorAll('thead tr:first-child > th')].map((th) => (th as HTMLElement).innerText.trim());
                if (heads.length === 0) return;
                if (!table.classList.contains('client-stack')) table.classList.add('client-stack');
                table.querySelectorAll('tbody > tr').forEach((tr) => {
                    [...tr.children].forEach((td, i) => {
                        const text = heads[i] ?? '';
                        if (td.getAttribute('data-label') !== text) td.setAttribute('data-label', text);
                    });
                });
            });
        };
        label();
        const observer = new MutationObserver(label);
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    const logout = () => router.post('/client/logout');

    return (
        <>
            <Head title={title}>
                <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" crossOrigin="anonymous" referrerPolicy="no-referrer" />
                <link rel="stylesheet" href="/backend/assets/css/plugins_4.css" />
                <link rel="stylesheet" href="/backend/assets/css/style_4.css" />
            </Head>
            <style>{`
                .client-active { color: #ffc107 !important; font-weight: 600 !important; }
                .client-user { display: flex; align-items: center; gap: 10px; }
                .client-user .avatar-initial { width: 38px; height: 38px; border-radius: 50%; background: var(--primary, #452B90); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; }
                @media (max-width: 575px) { .client-user .client-user-text { display: none; } }

                /* ---- Phones and small tablets ---- */
                @media (max-width: 767.98px) {
                    .client-portal .container-fluid { padding-left: 12px; padding-right: 12px; }
                    .client-portal .page-title { padding: 10px 4px; margin-bottom: 10px; }
                    .client-portal .page-title .breadcrumb { flex-wrap: wrap; row-gap: 2px; }
                    .client-portal .page-title h1 { font-size: 17px; }
                    .client-portal .card-body { padding: 14px; }

                    /* Tabs (Payment Receipt, Fill Application…) wrap instead of running off screen */
                    .client-portal .nav-scroll { flex-wrap: wrap !important; overflow: visible !important; column-gap: 14px !important; row-gap: 0; padding-left: 12px !important; padding-right: 12px !important; }
                    .client-portal .nav-scroll .nav-link { padding-top: 10px !important; padding-bottom: 10px !important; white-space: nowrap; }

                    /* Application header: status, date and invoice sit under the name, left aligned */
                    .client-portal .card.rounded-0 > .card-body > .d-flex > .text-end { text-align: left !important; width: 100%; }

                    /* Tables become one card per row, each cell labelled with its column */
                    .client-portal table.client-stack { min-width: 0 !important; border: 0; }
                    .client-portal table.client-stack thead { display: none; }
                    .client-portal table.client-stack,
                    .client-portal table.client-stack tbody,
                    .client-portal table.client-stack tr,
                    .client-portal table.client-stack td { display: block; width: 100% !important; max-width: none !important; }
                    .client-portal table.client-stack tr { border: 1px solid #e7e7ef; border-radius: 10px; margin-bottom: 12px; padding: 6px 12px; background: #fff; }
                    .client-portal table.client-stack tbody tr:hover > * { --bs-table-accent-bg: transparent; }
                    .client-portal table.client-stack td { position: relative; min-height: 36px; padding: 8px 0 8px 42% !important; border: 0; border-bottom: 1px dashed #eee; text-align: right !important; white-space: normal !important; word-break: break-word; }
                    .client-portal table.client-stack td:last-child { border-bottom: 0; }
                    .client-portal table.client-stack td::before { content: attr(data-label); position: absolute; left: 0; top: 9px; width: 40%; text-align: left; font-weight: 600; color: #6c757d; font-size: 12px; line-height: 1.3; }
                    .client-portal table.client-stack td[data-label=""],
                    .client-portal table.client-stack td[colspan] { padding-left: 0 !important; text-align: center !important; }
                    .client-portal table.client-stack td[data-label=""]::before,
                    .client-portal table.client-stack td[colspan]::before { display: none; }
                    .client-portal .pagination { flex-wrap: wrap; justify-content: center !important; }

                    /* Upload Document: each document is a card — name on top, status and file
                       under it (label above the value), full-width upload button */
                    .client-portal table.app-docs-table.client-stack tr { padding: 12px 14px; }
                    .client-portal table.app-docs-table.client-stack td { padding: 6px 0 !important; text-align: left !important; border-bottom: 0; min-height: 0; }
                    .client-portal table.app-docs-table.client-stack td::before { position: static; display: block; width: auto; margin-bottom: 3px; font-size: 11px; text-transform: uppercase; letter-spacing: .4px; }
                    .client-portal table.app-docs-table.client-stack td:nth-child(1) { display: none; }
                    .client-portal table.app-docs-table.client-stack td:nth-child(2) { padding-bottom: 10px !important; margin-bottom: 4px; border-bottom: 1px solid #eee; }
                    .client-portal table.app-docs-table.client-stack td:nth-child(2)::before,
                    .client-portal table.app-docs-table.client-stack td:last-child::before { display: none; }
                    .client-portal table.app-docs-table.client-stack td:nth-child(2) .fw-semibold { font-size: 15px; }
                    .client-portal table.app-docs-table.client-stack td:last-child { padding-top: 10px !important; }
                    .client-portal table.app-docs-table.client-stack td:last-child > div { display: flex; flex-wrap: wrap; gap: 8px; }
                    .client-portal table.app-docs-table.client-stack td:last-child .btn { flex: 1 1 auto; margin: 0 !important; padding-top: 9px; padding-bottom: 9px; }
                    .client-portal .card-header:has(+ .card-body .app-docs-table) .btn { padding: 4px 10px; }

                    /* Conversation: wider bubbles, a taller message area, big Send button */
                    .client-portal .booking-chat .card-header { padding: 12px 14px; gap: 8px; }
                    .client-portal .booking-chat .card-header .card-title { font-size: 15px; line-height: 1.4; }
                    .client-portal .booking-chat .chat-list { padding: 12px 10px; max-height: 62vh !important; }
                    .client-portal .booking-chat .chat-bubble { max-width: 88% !important; min-width: 0 !important; padding: 10px 12px !important; }
                    .client-portal .booking-chat .card-footer { padding: 10px; }
                    .client-portal .booking-chat .card-footer textarea { font-size: 16px; }
                    .client-portal .booking-chat .chat-actions { flex-wrap: nowrap !important; }
                    .client-portal .booking-chat .chat-actions > .btn { flex: 0 0 auto; padding: 8px 22px; }
                    .client-portal .booking-chat .chat-actions > div { flex: 1 1 0; }
                    .client-portal .booking-chat .chat-actions > div > .btn { padding-top: 8px; padding-bottom: 8px; }

                    /* Fill Application */
                    .client-portal .form-control, .client-portal .form-select { font-size: 16px; } /* no iPhone zoom on focus */
                    .client-portal .card-header { flex-wrap: wrap; gap: 8px; }
                    .client-portal .af-followup { padding: 10px !important; }
                    .client-portal .af-followup .af-followup { padding: 8px !important; }
                    .client-portal .af-followup .row { --bs-gutter-x: 0.75rem; }
                    .client-portal .af-file-chip { flex-wrap: wrap; height: auto; row-gap: 4px; }
                    .client-portal .af-file-name { flex: 1 1 100%; white-space: normal !important; overflow: visible !important; word-break: break-all; }
                    .client-portal .af-step-actions { padding: 12px 14px !important; }
                    .client-portal .af-step-actions > div { flex: 1 1 100%; flex-wrap: wrap; }
                    .client-portal .af-step-actions > div > .btn { flex: 1 1 0; padding-top: 9px; padding-bottom: 9px; white-space: nowrap; }
                    .client-portal .af-step-actions .af-next { width: 100%; justify-content: center; text-align: center; }

                    /* Text a step larger on phones (the dashboard theme's sizes are small); desktop unchanged */
                    .client-portal { font-size: 15px; }
                    .client-portal .page-title h1 { font-size: 19px; }
                    .client-portal .page-title .breadcrumb-item { font-size: 13.5px; }
                    .client-portal .card-title, .client-portal .card-header h4, .client-portal .card-header h5 { font-size: 17px; }
                    .client-portal p, .client-portal li, .client-portal td, .client-portal th,
                    .client-portal .list-group-item, .client-portal .alert { font-size: 15px; }
                    .client-portal small, .client-portal .small, .client-portal .text-muted.small { font-size: 13px !important; }
                    .client-portal label, .client-portal .form-label { font-size: 14px; }
                    .client-portal .btn { font-size: 15px; }
                    .client-portal .btn-sm { font-size: 14px; }
                    .client-portal .badge { font-size: 12.5px; }
                    .client-portal .nav-scroll .nav-link { font-size: 15px; }
                    .client-portal table.client-stack td::before { font-size: 13px; }
                    .client-portal table.app-docs-table.client-stack td::before { font-size: 12px; }
                    .client-portal table.app-docs-table.client-stack td:nth-child(2) .fw-semibold { font-size: 16px; }
                    .client-portal .booking-chat .card-header .card-title { font-size: 16px; }
                    .client-portal .booking-chat .chat-bubble { font-size: 15px; }
                    .header .header-left h5 { font-size: 16px; }
                    .deznav .metismenu > li > a .nav-text { font-size: 15.5px; }
                    .deznav .metismenu .menu-title { font-size: 12.5px; }
                }
            `}</style>

            <div id="main-wrapper" className={`show ${folded ? 'menu-toggle' : ''}`}>
                {/* Logo + hamburger */}
                <div className="nav-header">
                    <a href="/client/profile" className="brand-logo">
                        <img src={portal.logo || '/images/logo.png'} alt={portal.agencyName ?? ''} style={{ height: 45, width: 'auto', maxWidth: 150, objectFit: 'contain' }} />
                    </a>
                    <div className="nav-control" onClick={() => setFolded((f) => !f)} role="button" aria-label="Toggle menu">
                        <div className={`hamburger ${folded ? 'is-active' : ''}`}>
                            <span className="line"><i className="fa fa-bars" style={{ color: '#452B90', fontSize: 18 }}></i></span>
                        </div>
                    </div>
                </div>

                {/* Top bar: agency name, the client and Logout */}
                <div className="header">
                    <div className="header-content">
                        <nav className="navbar navbar-expand">
                            <div className="collapse navbar-collapse justify-content-between">
                                <div className="header-left d-flex align-items-center">
                                    <h5 className="mb-0 text-primary fw-bold">{portal.agencyName}</h5>
                                </div>
                                <ul className="navbar-nav header-right align-items-center">
                                    <SidebarTopbarControls sections={SECTIONS} prefs={sidebarPrefs} menu="client" saveUrl="/client/sidebar-preferences" buttonClass="btn btn-light btn-sm mx-1" />
                                    <li className="nav-item ms-2">
                                        <div className="client-user">
                                            <div className="avatar-initial">{(portal.clientName || '?').charAt(0).toUpperCase()}</div>
                                            <div className="client-user-text lh-sm">
                                                <div className="fw-semibold">{portal.clientName}</div>
                                                <small className="text-muted">{portal.clientEmail}</small>
                                            </div>
                                        </div>
                                    </li>
                                    <li className="nav-item ms-2">
                                        <button type="button" className="btn btn-outline-danger btn-sm" onClick={logout}>
                                            <i className="fa fa-sign-out-alt me-1"></i>Logout
                                        </button>
                                    </li>
                                </ul>
                            </div>
                        </nav>
                    </div>
                </div>

                {/* Sidebar */}
                <div className="deznav">
                    <div className="deznav-scroll">
                        <ul className="metismenu" id="menu">
                            {visible.map((section) => [
                                section.title && <li key={`t-${section.title}`} className="menu-title">{section.title}</li>,
                                ...section.entries.map((item) => {
                                    const path = url.split('?')[0];
                                    const href = item.href ?? '#';
                                    const active = item.exact ? path === href : path.startsWith(href);
                                    return (
                                        <li key={item.key} className={active ? 'mm-active' : ''}>
                                            <a href={href} className={active ? 'client-active' : ''} onClick={() => setFolded(false)}>
                                                <div className="menu-icon"><i className={item.icon}></i></div>
                                                <span className="nav-text ms-2">{item.label}</span>
                                            </a>
                                        </li>
                                    );
                                }),
                            ])}
                        </ul>
                    </div>
                </div>

                {/* Page */}
                <div className="content-body client-portal" ref={contentRef}>
                    <div className="container-fluid">
                        <div className="page-title">
                            <nav aria-label="breadcrumb">
                                <ol className="breadcrumb">
                                    <li><h1>{title}</h1></li>
                                    <li className="breadcrumb-item active">{portal.agencyName}</li>
                                </ol>
                            </nav>
                        </div>
                        {/* "Your profile has been updated." etc. */}
                        {flash?.success && (
                            <div className="alert alert-success d-flex align-items-center gap-2">
                                <i className="fa fa-check-circle"></i>{flash.success}
                            </div>
                        )}
                        {children}
                    </div>
                </div>

                <div className="footer">
                    <div className="copyright text-center">
                        <p className="mb-0">
                            &copy; {new Date().getFullYear()} {portal.agencyName}
                        </p>
                    </div>
                </div>
            </div>
        </>
    );
}
