import { useEffect, useRef, useState } from 'react';
import SidebarArranger from './SidebarArranger';
import { applySidebarPrefs, type NavSection, type SidebarPrefs } from '@/lib/sidebarPrefs';

/**
 * Topbar buttons for the person's own sidebar:
 *  - the items they took off the sidebar (a menu, only when there are some)
 *  - "Arrange sidebar" (what the sidebar shows, and in which order)
 */
export default function SidebarTopbarControls({ sections, prefs, menu, saveUrl, buttonClass = 'nav-link bg-white rounded-3 mx-1' }: {
    sections: NavSection[];
    prefs: SidebarPrefs | null | undefined;
    menu: 'backend' | 'client';
    saveUrl: string;
    buttonClass?: string;
}) {
    const { hidden } = applySidebarPrefs(sections, prefs);
    const [open, setOpen] = useState(false);
    const [arranging, setArranging] = useState(false);
    const ref = useRef<HTMLLIElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    return (
        <>
            {hidden.length > 0 && (
                <li className="nav-item" ref={ref} style={{ position: 'relative' }}>
                    <button type="button" className={buttonClass} title="More pages (not in your sidebar)" aria-label="More pages" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                        <i className="fa-solid fa-table-cells-large text-primary" />
                    </button>
                    {open && (
                        <div className="dropdown-menu dropdown-menu-end show p-2" style={{ position: 'absolute', top: '100%', right: 0, minWidth: 300, maxHeight: '70vh', overflowY: 'auto', zIndex: 9999 }}>
                            <div className="small text-muted px-2 pb-2 border-bottom mb-2">Not in your sidebar</div>
                            {hidden.map((e) => (
                                e.type === 'link' ? (
                                    <a key={e.key} href={e.href} className="dropdown-item rounded d-flex align-items-center gap-2 py-2">
                                        <i className={`${e.icon} text-primary`} style={{ width: 18, textAlign: 'center' }} />{e.label}
                                    </a>
                                ) : (
                                    <div key={e.key} className="mb-1">
                                        <div className="px-2 py-1 fw-semibold small d-flex align-items-center gap-2">
                                            <i className={`${e.icon} text-primary`} style={{ width: 18, textAlign: 'center' }} />{e.label}
                                        </div>
                                        {(e.children ?? []).filter((c) => !c.soon).map((c) => (
                                            <a key={c.href} href={c.href} className="dropdown-item rounded py-1" style={{ paddingLeft: 40, fontSize: 13 }}>{c.label}</a>
                                        ))}
                                    </div>
                                )
                            ))}
                            <div className="border-top mt-2 pt-2">
                                <button type="button" className="dropdown-item rounded small text-primary" onClick={() => { setOpen(false); setArranging(true); }}>
                                    <i className="fa-solid fa-sliders me-2" />Arrange sidebar…
                                </button>
                            </div>
                        </div>
                    )}
                </li>
            )}
            <li className="nav-item">
                <button type="button" className={buttonClass} title="Arrange sidebar" aria-label="Arrange sidebar" onClick={() => setArranging(true)}>
                    <i className="fa-solid fa-sliders text-primary" />
                </button>
            </li>
            {arranging && <SidebarArranger sections={sections} prefs={prefs} menu={menu} saveUrl={saveUrl} onClose={() => setArranging(false)} />}
        </>
    );
}
