import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { orderSections, type NavSection, type SidebarPrefs } from '@/lib/sidebarPrefs';

/**
 * Topbar "Arrange sidebar": tick what the sidebar shows, move items up or down
 * inside their section. Unticked items are listed in the topbar menu instead.
 */
export default function SidebarArranger({ sections, prefs, menu, saveUrl, onClose }: {
    sections: NavSection[];
    prefs: SidebarPrefs | null | undefined;
    menu: 'backend' | 'client';
    saveUrl: string;
    onClose: () => void;
}) {
    const [list, setList] = useState<NavSection[]>(() => orderSections(sections, prefs?.order ?? []));
    const [hidden, setHidden] = useState<Set<string>>(() => new Set(prefs?.hidden ?? []));
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const toggle = (key: string) => setHidden((h) => {
        const next = new Set(h);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });
    const move = (si: number, ei: number, dir: -1 | 1) => setList((l) => l.map((s, k) => {
        if (k !== si) return s;
        const entries = [...s.entries];
        const to = ei + dir;
        if (to < 0 || to >= entries.length) return s;
        [entries[ei], entries[to]] = [entries[to], entries[ei]];
        return { ...s, entries };
    }));
    const reset = () => { setList(sections); setHidden(new Set()); };
    const shownCount = list.reduce((n, s) => n + s.entries.filter((e) => !hidden.has(e.key)).length, 0);

    const save = () => {
        setSaving(true);
        router.post(saveUrl, {
            menu,
            hidden: [...hidden],
            order: list.flatMap((s) => s.entries.map((e) => e.key)),
        }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => onClose(),
            onFinish: () => setSaving(false),
        });
    };

    return (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 10050 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal-dialog modal-dialog-scrollable modal-lg">
                <div className="modal-content">
                    <div className="modal-header">
                        <div>
                            <h5 className="modal-title mb-0"><i className="fa-solid fa-sliders me-2 text-primary" />Arrange sidebar</h5>
                            <small className="text-muted">Tick what your sidebar shows. Unticked items move to the <i className="fa-solid fa-table-cells-large mx-1" />menu in the top bar. Only you see this arrangement.</small>
                        </div>
                        <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
                    </div>
                    <div className="modal-body">
                        {list.map((section, si) => (
                            <div key={si} className="mb-3">
                                {section.title && <div className="text-uppercase fw-bold small text-muted mb-1">{section.title}</div>}
                                <ul className="list-group">
                                    {section.entries.map((e, ei) => {
                                        const shown = !hidden.has(e.key);
                                        return (
                                            <li key={e.key} className="list-group-item d-flex align-items-center gap-2 py-2" style={{ opacity: shown ? 1 : 0.6 }}>
                                                <input id={`arr-${e.key}`} type="checkbox" className="form-check-input m-0" checked={shown} onChange={() => toggle(e.key)} />
                                                <label htmlFor={`arr-${e.key}`} className="flex-grow-1 mb-0 d-flex align-items-center gap-2" style={{ cursor: 'pointer' }}>
                                                    <i className={`${e.icon} text-primary`} style={{ width: 18, textAlign: 'center' }} />
                                                    <span>{e.label}</span>
                                                    {e.children?.length ? (() => { const n = e.children.filter((c) => !c.soon).length; return <small className="text-muted">({n} page{n === 1 ? '' : 's'})</small>; })() : null}
                                                    {!shown && <span className="badge bg-light text-dark border ms-1">in top bar</span>}
                                                </label>
                                                <div className="btn-group btn-group-sm">
                                                    <button type="button" className="btn btn-outline-secondary" disabled={ei === 0} onClick={() => move(si, ei, -1)} title="Move up" aria-label={`Move ${e.label} up`}>
                                                        <i className="fa-solid fa-arrow-up" />
                                                    </button>
                                                    <button type="button" className="btn btn-outline-secondary" disabled={ei === section.entries.length - 1} onClick={() => move(si, ei, 1)} title="Move down" aria-label={`Move ${e.label} down`}>
                                                        <i className="fa-solid fa-arrow-down" />
                                                    </button>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>
                    <div className="modal-footer justify-content-between">
                        <button type="button" className="btn btn-link text-secondary" onClick={reset}>
                            <i className="fa-solid fa-rotate-left me-1" />Show all, default order
                        </button>
                        <div className="d-flex align-items-center gap-2">
                            <small className="text-muted">{shownCount} in sidebar</small>
                            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
