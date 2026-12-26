import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Flight search From / To: Country (with flag) → State → Airport.
 * Choosing a state loads its airports (freeairportdb, via our API) and selects
 * the first one automatically; the airport stays changeable, and any airport
 * can be found by typing a city, airport name or code.
 */

export interface LocCountry { uid: string; countryCode: string; countryName: string; flag_url: string }
export interface LocState { code: string; name: string }
export interface Airport {
    iata: string; icao?: string | null; name: string; city: string;
    region_code: string; region_name: string; country_code: string; country_name: string; type: string;
}
export interface LocationValue { country: LocCountry | null; state: LocState | null; airport: Airport | null }

export const emptyLocation: LocationValue = { country: null, state: null, airport: null };

/** "Chandigarh (IXC) – Shaheed Bhagat Singh International Airport, India" */
export const airportLabel = (a: Airport | null) => (a ? `${a.city || a.name} (${a.iata}) – ${a.name}, ${a.country_name}` : '');

const inputStyle: React.CSSProperties = {
    width: '100%', padding: '8px 30px 8px 36px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px',
    height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500, background: '#fff',
};
const smallLabel: React.CSSProperties = { display: 'block', fontSize: '10px', color: '#000', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 4px' };
const menuStyle: React.CSSProperties = {
    position: 'absolute', top: '100%', left: 0, right: 0, minWidth: '100%', marginTop: '4px', background: '#fff', borderRadius: '6px',
    boxShadow: '0 4px 16px rgba(0,0,0,.14)', zIndex: 200, maxHeight: '240px', overflowY: 'auto', textAlign: 'left',
};
const rowStyle: React.CSSProperties = { padding: '9px 12px', borderBottom: '1px solid #f3f3f3', cursor: 'pointer', fontSize: '13px', color: '#333', display: 'flex', alignItems: 'center', gap: '8px' };

/** A text box that filters a list; the chosen item shows as its label */
function SearchSelect<T>({ label, icon, placeholder, items, value, itemKey, itemLabel, renderItem, onPick, disabled, loading, onType, emptyText, leading }: {
    label: string; icon: string; placeholder: string; items: T[]; value: T | null;
    itemKey: (t: T) => string; itemLabel: (t: T) => string; renderItem?: (t: T) => React.ReactNode;
    onPick: (t: T) => void; disabled?: boolean; loading?: boolean; onType?: (q: string) => void; emptyText?: string;
    leading?: React.ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setQuery(''); } };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return items;
        const hits = items.filter((t) => itemLabel(t).toLowerCase().includes(q));
        // names starting with the text first
        return hits.sort((a, b) => Number(!itemLabel(a).toLowerCase().startsWith(q)) - Number(!itemLabel(b).toLowerCase().startsWith(q)));
    }, [items, query, itemLabel]);

    return (
        <div ref={ref} style={{ position: 'relative', width: '100%' }}>
            <label style={smallLabel}>{label}</label>
            <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', display: 'flex' }}>
                    {value && leading ? leading : <i className={icon}></i>}
                </span>
                <input
                    type="text"
                    disabled={disabled}
                    placeholder={loading ? 'Loading…' : placeholder}
                    value={open ? query : value ? itemLabel(value) : ''}
                    onChange={(e) => { setQuery(e.target.value); setOpen(true); onType?.(e.target.value); }}
                    onFocus={(e) => { setOpen(true); setQuery(''); e.currentTarget.style.borderColor = '#0499ff'; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = '#ddd'; }}
                    style={{ ...inputStyle, ...(disabled ? { background: '#f5f5f5', cursor: 'not-allowed' } : {}) }}
                    title={value ? itemLabel(value) : undefined}
                />
                <i className="fa fa-chevron-down" style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: '#999', pointerEvents: 'none' }}></i>
            </div>
            {open && !disabled && (
                <div style={menuStyle}>
                    {loading && <div style={{ ...rowStyle, color: '#999', cursor: 'default' }}>Loading…</div>}
                    {!loading && shown.length === 0 && <div style={{ ...rowStyle, color: '#999', cursor: 'default' }}>{emptyText ?? 'Nothing found'}</div>}
                    {shown.map((t) => (
                        <div
                            key={itemKey(t)}
                            style={{ ...rowStyle, background: value && itemKey(value) === itemKey(t) ? '#eef7ff' : '#fff' }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { onPick(t); setOpen(false); setQuery(''); }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = '#f5faff')}
                            onMouseLeave={(e) => (e.currentTarget.style.background = value && itemKey(value) === itemKey(t) ? '#eef7ff' : '#fff')}
                        >
                            {renderItem ? renderItem(t) : itemLabel(t)}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

const flag = (url: string) => <img src={url} alt="" style={{ width: 18, height: 13, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} />;

export default function AirportLocationPicker({ title, countries, loadingCountries, value, onChange }: {
    title: string;
    countries: LocCountry[];
    loadingCountries?: boolean;
    value: LocationValue;
    onChange: (v: LocationValue) => void;
}) {
    const [states, setStates] = useState<LocState[]>([]);
    const [loadingStates, setLoadingStates] = useState(false);
    const [airports, setAirports] = useState<Airport[]>([]);
    const [loadingAirports, setLoadingAirports] = useState(false);
    const [fallback, setFallback] = useState(false);
    const [found, setFound] = useState<Airport[]>([]);
    const searchTimer = useRef<number | undefined>(undefined);

    const countryCode = value.country?.countryCode ?? '';
    const stateCode = value.state?.code ?? '';

    // The country's states
    useEffect(() => {
        setStates([]);
        if (!countryCode) return;
        let live = true;
        setLoadingStates(true);
        fetch(`/api/locations/countries/${countryCode}/states`, { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : []))
            .then((list) => { if (live) setStates(list); })
            .catch(() => {})
            .finally(() => { if (live) setLoadingStates(false); });
        return () => { live = false; };
    }, [countryCode]);

    // The airports of the state (or the country's, when there's no state / none in it)
    useEffect(() => {
        setAirports([]); setFallback(false);
        if (!countryCode) return;
        let live = true;
        setLoadingAirports(true);
        fetch(`/api/locations/airports?country=${countryCode}${stateCode ? `&state=${encodeURIComponent(stateCode)}` : ''}`, { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : { airports: [], fallback: false }))
            .then((d) => {
                if (!live) return;
                setAirports(d.airports ?? []);
                setFallback(Boolean(d.fallback));
                // A state was just chosen: its first airport is selected (still changeable)
                if (stateCode && !value.airport && d.airports?.length) onChange({ ...value, airport: d.airports[0] });
            })
            .catch(() => {})
            .finally(() => { if (live) setLoadingAirports(false); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [countryCode, stateCode]);

    // Typing in Airport: also look worldwide (city, airport name or code)
    const typeAirport = (q: string) => {
        window.clearTimeout(searchTimer.current);
        if (q.trim().length < 2) { setFound([]); return; }
        searchTimer.current = window.setTimeout(() => {
            fetch(`/api/locations/airports/search?q=${encodeURIComponent(q.trim())}`, { headers: { Accept: 'application/json' } })
                .then((r) => (r.ok ? r.json() : { airports: [] }))
                .then((d) => setFound(d.airports ?? []))
                .catch(() => {});
        }, 350);
    };

    const airportItems = useMemo(() => {
        const seen = new Set<string>();
        return [...(value.airport ? [value.airport] : []), ...airports, ...found].filter((a) => (seen.has(a.iata) ? false : (seen.add(a.iata), true)));
    }, [airports, found, value.airport]);

    return (
        <div style={{ width: '100%' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#0499ff', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '6px' }}>{title}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                <SearchSelect<LocCountry>
                    label="Country"
                    icon="fa fa-globe"
                    placeholder="Search country"
                    items={countries}
                    value={value.country}
                    loading={loadingCountries}
                    itemKey={(c) => c.uid}
                    itemLabel={(c) => c.countryName}
                    leading={value.country ? flag(value.country.flag_url) : undefined}
                    renderItem={(c) => <>{flag(c.flag_url)}<span>{c.countryName}</span><span style={{ marginLeft: 'auto', color: '#aaa', fontSize: '11px' }}>{c.countryCode}</span></>}
                    onPick={(c) => { if (c.uid !== value.country?.uid) onChange({ country: c, state: null, airport: null }); }}
                />
                <SearchSelect<LocState>
                    label="State"
                    icon="fa fa-map"
                    placeholder={value.country ? 'Search state' : 'Choose country first'}
                    items={states}
                    value={value.state}
                    disabled={!value.country}
                    loading={loadingStates}
                    itemKey={(s) => s.code}
                    itemLabel={(s) => s.name}
                    emptyText="No states found"
                    onPick={(s) => { if (s.code !== value.state?.code) onChange({ ...value, state: s, airport: null }); }}
                />
            </div>
            <SearchSelect<Airport>
                label="Airport"
                icon="fa fa-plane"
                placeholder={value.country ? 'Type city, airport or code' : 'Choose country and state'}
                items={airportItems}
                value={value.airport}
                loading={loadingAirports && !airportItems.length}
                itemKey={(a) => a.iata}
                itemLabel={airportLabel}
                onType={typeAirport}
                emptyText="No airport found — type a city or airport code"
                renderItem={(a) => (
                    <>
                        <strong style={{ minWidth: 34, color: '#0499ff' }}>{a.iata}</strong>
                        <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                            <span>{a.city || a.name}</span>
                            <span style={{ fontSize: '11px', color: '#888' }}>{a.name}{a.region_name ? `, ${a.region_name}` : ''}, {a.country_name}</span>
                        </span>
                    </>
                )}
                onPick={(a) => {
                    // An airport found elsewhere: its country and state follow it
                    const country = a.country_code && a.country_code !== value.country?.countryCode
                        ? countries.find((c) => c.countryCode === a.country_code) ?? value.country
                        : value.country;
                    const state = a.region_code && a.region_code !== value.state?.code && !a.region_code.includes('-U-')
                        ? { code: a.region_code, name: a.region_name }
                        : value.state;
                    onChange({ country, state, airport: a });
                }}
            />
            {value.state && fallback && !loadingAirports && (
                <div style={{ fontSize: '11px', color: '#b26a00', marginTop: '4px' }}>
                    No airport in {value.state.name}: showing {value.country?.countryName}'s airports.
                </div>
            )}
        </div>
    );
}
