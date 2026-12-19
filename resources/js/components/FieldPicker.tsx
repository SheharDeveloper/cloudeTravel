import { useEffect, useMemo, useRef, useState } from 'react';

export type PickerOption = { value: string; label: string; group: string };

/**
 * A compact, searchable picker for long grouped lists (e.g. 300 client
 * details). The list floats under the box (fixed position, so a scrolling
 * panel never cuts it off), filters as you type, and works with the keyboard
 * (↑ ↓ Enter, Esc).
 */
export default function FieldPicker({ value, options, onChange, placeholder = 'Choose…', invalid = false, ariaLabel }: {
    value: string | null;
    options: PickerOption[];
    onChange: (value: string | null) => void;
    placeholder?: string;
    invalid?: boolean;
    ariaLabel?: string;
}) {
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState('');
    const [active, setActive] = useState(0);
    const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const selected = options.find((o) => o.value === value) ?? null;

    const matches = useMemo(() => {
        const t = term.trim().toLowerCase();
        return t ? options.filter((o) => o.label.toLowerCase().includes(t) || o.group.toLowerCase().includes(t)) : options;
    }, [options, term]);

    // Where the floating list goes (below the box, or above when there's no room)
    const place = () => {
        const r = boxRef.current?.getBoundingClientRect();
        if (!r) return;
        const up = window.innerHeight - r.bottom < 280 && r.top > 280;
        setRect({ left: r.left, top: up ? r.top : r.bottom, width: Math.max(r.width, 280), up });
    };

    useEffect(() => {
        if (!open) return;
        place();
        const close = (e: MouseEvent) => {
            if (!boxRef.current?.contains(e.target as Node) && !listRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const follow = () => place();
        document.addEventListener('mousedown', close);
        window.addEventListener('scroll', follow, true);
        window.addEventListener('resize', follow);
        return () => {
            document.removeEventListener('mousedown', close);
            window.removeEventListener('scroll', follow, true);
            window.removeEventListener('resize', follow);
        };
    }, [open]);

    useEffect(() => setActive(0), [term]);
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const choose = (o: PickerOption | null) => {
        onChange(o ? o.value : null);
        setOpen(false);
        setTerm('');
    };

    const onKey = (e: React.KeyboardEvent) => {
        if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
            setOpen(true);
            e.preventDefault();
            return;
        }
        if (e.key === 'ArrowDown') { setActive((a) => Math.min(a + 1, matches.length - 1)); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { setActive((a) => Math.max(a - 1, 0)); e.preventDefault(); }
        else if (e.key === 'Enter') { if (matches[active]) choose(matches[active]); e.preventDefault(); }
        else if (e.key === 'Escape') { setOpen(false); setTerm(''); }
    };

    let lastGroup = '';

    return (
        <div ref={boxRef} className="position-relative">
            <input
                ref={inputRef}
                type="text"
                className={`form-control form-control-sm ${invalid ? 'is-invalid' : ''}`}
                style={{ paddingRight: 28, cursor: 'pointer' }}
                placeholder={selected ? `${selected.label}` : placeholder}
                value={open ? term : selected ? `${selected.label}  ·  ${selected.group}` : ''}
                onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onKeyDown={onKey}
                aria-label={ariaLabel}
                aria-expanded={open}
                role="combobox"
                autoComplete="off"
            />
            <i className={`fa fa-chevron-${open ? 'up' : 'down'} position-absolute text-muted`} style={{ right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 11, pointerEvents: 'none' }}></i>

            {open && rect && (
                <div
                    ref={listRef}
                    role="listbox"
                    className="bg-white border rounded shadow"
                    style={{
                        position: 'fixed',
                        left: rect.left,
                        width: rect.width,
                        ...(rect.up ? { bottom: window.innerHeight - rect.top + 2 } : { top: rect.top + 2 }),
                        maxHeight: 260,
                        overflowY: 'auto',
                        zIndex: 2000,
                        fontSize: 13,
                    }}
                >
                    {selected && (
                        <div className="px-2 py-1 text-danger border-bottom" style={{ cursor: 'pointer' }} onMouseDown={(e) => { e.preventDefault(); choose(null); }}>
                            <i className="fa fa-times me-1"></i>Clear
                        </div>
                    )}
                    {matches.length === 0 && <div className="px-2 py-2 text-muted">Nothing matches “{term}”.</div>}
                    {matches.map((o, i) => {
                        const header = o.group !== lastGroup;
                        lastGroup = o.group;
                        return (
                            <div key={`${o.group}-${o.value}`}>
                                {header && <div className="px-2 pt-2 pb-1 text-uppercase fw-semibold text-muted" style={{ fontSize: 10, letterSpacing: '.04em', background: '#f8f9fa' }}>{o.group}</div>}
                                <div
                                    data-index={i}
                                    role="option"
                                    aria-selected={o.value === value}
                                    className="px-3 py-1 text-truncate"
                                    style={{
                                        cursor: 'pointer',
                                        background: i === active ? '#e7f1ff' : o.value === value ? '#f1f8f3' : undefined,
                                        fontWeight: o.value === value ? 600 : undefined,
                                    }}
                                    onMouseEnter={() => setActive(i)}
                                    onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                                    title={`${o.label} — ${o.group}`}
                                >
                                    {o.label}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
