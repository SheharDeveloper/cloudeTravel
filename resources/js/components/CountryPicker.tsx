import { useEffect, useMemo, useRef, useState } from 'react';

export interface CountryOption { uid: string; countryName: string; countryCode?: string; flag_url?: string }

/**
 * Searchable country picker with flags (like the visa search).
 * The value is the country's uid, or its name with by="name" (e.g. a flight's
 * Departure / Arrival Country, saved as text). A name that isn't in the list
 * (typed before the picker existed) is still shown.
 */
export default function CountryPicker({ countries, value, onChange, invalid, by = 'uid', small = false, placeholder = '--select--' }: {
    countries: CountryOption[];
    value: string;
    onChange: (value: string) => void;
    invalid?: boolean;
    by?: 'uid' | 'name';
    small?: boolean;
    placeholder?: string;
}) {
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState('');
    const box = useRef<HTMLDivElement>(null);
    const keyOf = (c: CountryOption) => (by === 'name' ? c.countryName : c.uid);
    const chosen = countries.find((c) => (by === 'name' ? c.countryName.toLowerCase() === value.trim().toLowerCase() : c.uid === value));

    useEffect(() => {
        const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) { setOpen(false); setTerm(''); } };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const matches = useMemo(() => {
        const t = term.trim().toLowerCase();
        if (!t) return countries;
        // Exact code, then names starting with the text, then the rest containing it
        const rank = (c: CountryOption) => (c.countryCode ?? '').toLowerCase() === t ? 0 : c.countryName.toLowerCase().startsWith(t) ? 1 : 2;
        return countries
            .filter((c) => c.countryName.toLowerCase().includes(t) || (c.countryCode ?? '').toLowerCase() === t)
            .sort((a, b) => rank(a) - rank(b));
    }, [countries, term]);

    const pick = (c: CountryOption) => { onChange(keyOf(c)); setOpen(false); setTerm(''); };
    const flag = (c?: CountryOption) => c?.flag_url
        ? <img src={c.flag_url} alt="" width={small ? 20 : 22} height={small ? 14 : 16} style={{ objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
        : <i className="fa-solid fa-location-dot text-info"></i>;
    const shown = chosen?.countryName ?? (by === 'name' ? value : '');

    return (
        <div ref={box} className="position-relative">
            <button type="button" className={`form-select ${small ? 'form-select-sm' : ''} d-flex align-items-center gap-2 text-start ${invalid ? 'is-invalid' : ''}`}
                style={small ? { fontSize: 13 } : undefined}
                onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}>
                {flag(chosen)}
                <span className={`flex-grow-1 text-truncate ${shown ? '' : 'text-muted'}`}>{shown || placeholder}</span>
            </button>
            {open && (
                <div className="position-absolute start-0 bg-white border rounded shadow mt-1" style={{ zIndex: 40, minWidth: '100%', width: 'max-content', maxWidth: 320 }}>
                    <div className="p-2 border-bottom">
                        <input autoFocus type="text" className="form-control form-control-sm" placeholder="Search country…" value={term}
                            onChange={(e) => setTerm(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); pick(matches[0]); } if (e.key === 'Escape') setOpen(false); }} />
                    </div>
                    <ul role="listbox" className="list-unstyled m-0" style={{ maxHeight: 260, overflowY: 'auto' }}>
                        {matches.length === 0 && <li className="px-3 py-2 text-muted small">No country found</li>}
                        {matches.map((c) => (
                            <li key={c.uid}>
                                <button type="button" role="option" aria-selected={c === chosen}
                                    className="btn btn-sm w-100 d-flex align-items-center justify-content-start gap-2 text-start rounded-0 px-3 py-2"
                                    style={{ background: c === chosen ? '#e8f5fc' : undefined }}
                                    onClick={() => pick(c)}>
                                    {flag(c)}
                                    <span>{c.countryName}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
