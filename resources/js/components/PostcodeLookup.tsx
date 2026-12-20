import { useState } from 'react';

/** One address from "Find address" (AddressLookupService) */
export interface LookedUpAddress {
    id: string;
    label: string;
    lines: string[];
    address: string;      // the lines, one per row
    organisation: string;
    street: string;       // the street on its own
    town: string;
    county: string;
    region: string;       // England, Scotland…
    country: string;      // United Kingdom
    postcode: string;
}

/**
 * UK postcode → pick the address → onSelect fills the form's address fields.
 * The fields stay editable (and can be typed by hand for non-UK addresses).
 */
export default function PostcodeLookup({ onSelect, endpoint = '/admin/address-lookup', initialPostcode = '', label = 'Find address by UK postcode' }: {
    onSelect: (address: LookedUpAddress) => void;
    endpoint?: string;
    initialPostcode?: string;
    label?: string;
}) {
    const [postcode, setPostcode] = useState(initialPostcode);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [results, setResults] = useState<LookedUpAddress[] | null>(null);
    const [chosen, setChosen] = useState('');

    const find = async () => {
        const pc = postcode.trim();
        if (!pc) { setError('Enter a postcode.'); return; }
        setLoading(true); setError(''); setResults(null); setChosen('');
        try {
            const res = await fetch(`${endpoint}?postcode=${encodeURIComponent(pc)}`, {
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin',
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) { setError(data.message || 'Address lookup failed. Please type the address.'); return; }
            if (data.postcode) setPostcode(data.postcode);
            setResults(data.addresses ?? []);
            if (!data.addresses?.length) setError(data.message || 'No addresses found for this postcode.');
        } catch {
            setError('Address lookup failed. Please type the address.');
        } finally {
            setLoading(false);
        }
    };

    const choose = (id: string) => {
        setChosen(id);
        const a = results?.find((x) => x.id === id);
        if (a) onSelect(a);
    };

    return (
        <div className="p-3 mb-4 rounded border" style={{ background: '#f8fbff' }}>
            <label className="form-label fw-semibold mb-2"><i className="fa-solid fa-location-dot me-2 text-primary" />{label}</label>
            <div className="d-flex gap-2 flex-wrap">
                <input
                    type="text"
                    className="form-control"
                    style={{ maxWidth: 220, textTransform: 'uppercase' }}
                    placeholder="e.g. UB2 4DB"
                    value={postcode}
                    onChange={(e) => setPostcode(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } }}
                    aria-label="Postcode"
                />
                <button type="button" className="btn btn-primary" onClick={find} disabled={loading}>
                    {loading ? <><span className="spinner-border spinner-border-sm me-1" />Finding…</> : <><i className="fa-solid fa-magnifying-glass me-1" />Find address</>}
                </button>
            </div>
            {results && results.length > 0 && (
                <select className="form-select mt-2" value={chosen} onChange={(e) => choose(e.target.value)} aria-label="Choose the address">
                    <option value="">— {results.length} address{results.length === 1 ? '' : 'es'} found: choose one —</option>
                    {results.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                </select>
            )}
            {error && <div className="small text-danger mt-2">{error}</div>}
            {!error && <div className="form-text">Pick the address to fill the fields below; you can still edit them.</div>}
        </div>
    );
}
