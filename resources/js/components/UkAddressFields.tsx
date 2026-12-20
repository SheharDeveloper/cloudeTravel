import PostcodeLookup from '@/components/PostcodeLookup';

/**
 * The address step of the staff and agency forms: find by UK postcode, then
 * editable fields. Saved in the forms' existing fields:
 *   zip_code_id = postcode, address_id = address line, street_id = street,
 *   address_name = the full address (one line per row), city, county, country.
 */
export interface UkAddressValue {
    zip_code_id: string;
    address_id: string;
    street_id: string;
    address_name: string;
    city: string;
    county: string;
    country: string;
}

type LegacyZip = { id: string; code: string; city?: string; county?: string; country?: string; addresses?: { id: string; name: string; streets?: { id: string; name: string }[] }[] };

/**
 * Older records saved ids from the sample address list (zip_ub24db, addr_…, str_…):
 * shown as their text so they can be kept or replaced.
 */
export function fromLegacyIds<T extends Partial<UkAddressValue>>(value: T, addressData?: LegacyZip[] | null): T {
    if (!addressData || !value.zip_code_id?.startsWith('zip_')) return value;
    const zip = addressData.find((z) => z.id === value.zip_code_id);
    const addr = zip?.addresses?.find((a) => a.id === value.address_id);
    const street = addr?.streets?.find((s) => s.id === value.street_id);
    return {
        ...value,
        zip_code_id: zip?.code ?? '',
        address_id: addr?.name ?? (value.address_id?.startsWith('addr_') ? '' : value.address_id),
        street_id: street?.name ?? (value.street_id?.startsWith('str_') ? '' : value.street_id),
        city: value.city || zip?.city || '',
        county: value.county || zip?.county || '',
        country: value.country || zip?.country || '',
    };
}

export default function UkAddressFields({ value, onChange, errors = {} }: {
    value: UkAddressValue;
    onChange: (patch: Partial<UkAddressValue>, touched: string[]) => void;
    errors?: Record<string, string | undefined>;
}) {
    const field = (key: keyof UkAddressValue, label: string, placeholder = '', required = false, col = 'col-sm-6') => (
        <div className={`${col} mb-4`}>
            <label className="form-label">{label}{required && <span className="text-danger"> *</span>}</label>
            <input type="text" className={`form-control ${errors[key] ? 'is-invalid' : ''}`} placeholder={placeholder}
                value={value[key] ?? ''} onChange={(e) => onChange({ [key]: e.target.value }, [key])} />
            {errors[key] && <div className="invalid-feedback d-block">{errors[key]}</div>}
        </div>
    );

    return (
        <div className="row">
            <div className="col-12">
                <PostcodeLookup initialPostcode={value.zip_code_id} onSelect={(a) => onChange({
                    zip_code_id: a.postcode,
                    address_id: a.lines[0] ?? '',
                    street_id: a.street || a.lines[a.lines.length - 1] || '',
                    address_name: a.address,
                    city: a.town,
                    county: a.county,
                    country: a.country,
                }, ['zip_code_id', 'address_id', 'street_id', 'city', 'county', 'country', 'address'])} />
            </div>
            {field('zip_code_id', 'Postcode', 'e.g. UB2 4DB', true)}
            {field('address_id', 'Address (house / building)', 'e.g. 28a-28b King Street', true)}
            {field('street_id', 'Street', 'e.g. King Street', true)}
            {field('city', 'City / Town', 'e.g. Southall')}
            {field('county', 'County', 'e.g. Middlesex')}
            {field('country', 'Country', 'e.g. United Kingdom', true)}
            <div className="col-12 mb-4">
                <label className="form-label">Full Address</label>
                <textarea className={`form-control ${errors.address ? 'is-invalid' : ''}`} rows={2} value={value.address_name ?? ''}
                    onChange={(e) => onChange({ address_name: e.target.value }, ['address'])} />
                {errors.address && <div className="invalid-feedback d-block">{errors.address}</div>}
            </div>
        </div>
    );
}
