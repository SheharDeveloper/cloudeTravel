import { useState, useEffect, useRef } from 'react';
import { usePage } from '@inertiajs/react';
import BookingModal from '@/components/BookingModal';
import { countryService } from '@/services/countryService';

interface VisasSearchFormProps {
    prefilledVisaType?: string;
    disableVisaType?: boolean;
}

export default function VisasSearchForm({ prefilledVisaType = '', disableVisaType = false }: VisasSearchFormProps = {}): React.ReactElement {
    const [destinationCountry, setDestinationCountry] = useState('');
    const [passportCountry, setPassportCountry] = useState('');
    const [visaType, setVisaType] = useState(prefilledVisaType);
    const [numberOfTravelers, setNumberOfTravelers] = useState(1);
    const [travelDate, setTravelDate] = useState('');
    const [showDestinationDropdown, setShowDestinationDropdown] = useState(false);
    const [showPassportDropdown, setShowPassportDropdown] = useState(false);
    const [destinationSearch, setDestinationSearch] = useState('');
    const [passportSearch, setPassportSearch] = useState('');
    const { visas } = usePage().props as unknown as { visas?: any[] };
    const visaTypesList: any[] = visas ?? [];
    const [visaSearch, setVisaSearch] = useState('');
    const [showVisaDropdown, setShowVisaDropdown] = useState(false);
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [countries, setCountries] = useState<any[]>([]);
    const [loadingCountries, setLoadingCountries] = useState(true);

    // Refs for click-outside detection
    const destinationRef = useRef<HTMLDivElement>(null);
    const passportRef = useRef<HTMLDivElement>(null);
    const visaRef = useRef<HTMLDivElement>(null);

    // Fetch countries on component mount
    useEffect(() => {
        const fetchCountries = async () => {
            setLoadingCountries(true);
            const data = await countryService.getAllCountries();
            setCountries(data);
            setLoadingCountries(false);
        };
        fetchCountries();
    }, []);

    // Handle click outside to close dropdowns
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;

            // Close destination dropdown if clicked outside
            if (destinationRef.current && !destinationRef.current.contains(target)) {
                setShowDestinationDropdown(false);
            }
            // Close passport dropdown if clicked outside
            if (passportRef.current && !passportRef.current.contains(target)) {
                setShowPassportDropdown(false);
            }
            // Close visa dropdown if clicked outside
            if (visaRef.current && !visaRef.current.contains(target)) {
                setShowVisaDropdown(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filterCountries = (search: string) => {
        if (!search || !countries.length) return countries;
        return countries.filter((country: any) =>
            country.code.toLowerCase().includes(search.toLowerCase()) ||
            country.name.toLowerCase().includes(search.toLowerCase())
        );
    };

    const handleVisaSearch = () => {
        if (!destinationCountry || !passportCountry || !travelDate) {
            alert('Please fill in all required fields');
            return;
        }

        setShowBookingModal(true);
    };

    const handleCloseBookingModal = () => {
        setShowBookingModal(false);
    };

    const handleBookingSuccess = () => {
        setDestinationCountry('');
        setPassportCountry('');
        setVisaType('');
        setTravelDate('');
        setNumberOfTravelers(1);
        setDestinationSearch('');
        setPassportSearch('');
        setVisaSearch('');
    };

    return (
        <div>
            {/* Row 1: Destination Country, Passport Country, Visa Type - 3 columns */}
            <div className="ct-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '14px', alignItems: 'flex-start', position: 'relative' }}>
                {/* Destination Country */}
                <div ref={destinationRef} className="ct-field" style={{ position: 'relative', width: '100%', margin: 0, padding: 0 }}>
                    <label style={{ display: 'block', fontSize: '11px', color: '#000000', marginBottom: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>DESTINATION</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '16px', top: 'calc(50% + 14px)', transform: 'translateY(-50%)', fontSize: '18px', color: '#000000', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-globe"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="text"
                        placeholder="Search destination..."
                        value={destinationCountry ? `${countries.find((c: any) => c.code === destinationCountry)?.code} - ${countries.find((c: any) => c.code === destinationCountry)?.name}` : destinationSearch}
                        onChange={(e) => {
                            setDestinationSearch(e.target.value);
                            setDestinationCountry('');
                            setShowDestinationDropdown(true);
                        }}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500 }}
                        onFocus={(e) => {
                            setShowDestinationDropdown(true);
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                    {showDestinationDropdown && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '6px', background: '#fff', borderRadius: '6px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 100, maxHeight: '200px', overflowY: 'auto' }}>
                            {filterCountries(destinationSearch).length > 0 ? (
                                filterCountries(destinationSearch).map(country => (
                                    <div
                                        key={country.code}
                                        onClick={() => {
                                            setDestinationCountry(country.code);
                                            setDestinationSearch('');
                                            setShowDestinationDropdown(false);
                                        }}
                                        style={{ padding: '12px 12px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', fontSize: '13px', color: '#000000', transition: 'background 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9f9f9'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                    >
                                        <strong>{country.code}</strong> - {country.name}
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '12px', color: '#000000', fontSize: '13px', textAlign: 'center' }}>No countries found</div>
                            )}
                        </div>
                    )}
                </div>

                {/* Passport Country */}
                <div ref={passportRef} className="ct-field" style={{ position: 'relative', width: '100%', margin: 0, padding: 0 }}>
                    <label style={{ display: 'block', fontSize: '11px', color: '#000000', marginBottom: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>PASSPORT</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '16px', top: 'calc(50% + 14px)', transform: 'translateY(-50%)', fontSize: '18px', color: '#000000', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-passport"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="text"
                        placeholder="Search passport country..."
                        value={passportCountry ? `${countries.find((c: any) => c.code === passportCountry)?.code} - ${countries.find((c: any) => c.code === passportCountry)?.name}` : passportSearch}
                        onChange={(e) => {
                            setPassportSearch(e.target.value);
                            setPassportCountry('');
                            setShowPassportDropdown(true);
                        }}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500 }}
                        onFocus={(e) => {
                            setShowPassportDropdown(true);
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                    {showPassportDropdown && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '6px', background: '#fff', borderRadius: '6px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 100, maxHeight: '200px', overflowY: 'auto' }}>
                            {filterCountries(passportSearch).length > 0 ? (
                                filterCountries(passportSearch).map(country => (
                                    <div
                                        key={country.code}
                                        onClick={() => {
                                            setPassportCountry(country.code);
                                            setPassportSearch('');
                                            setShowPassportDropdown(false);
                                        }}
                                        style={{ padding: '12px 12px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', fontSize: '13px', color: '#000000', transition: 'background 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9f9f9'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                    >
                                        <strong>{country.code}</strong> - {country.name}
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '12px', color: '#000000', fontSize: '13px', textAlign: 'center' }}>No countries found</div>
                            )}
                        </div>
                    )}
                </div>

                {/* Visa Type - Searchable Dropdown */}
                <div ref={visaRef} className="ct-field" style={{ width: '100%', position: 'relative' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: '#000000', marginBottom: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>VISA TYPE</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '16px', top: 'calc(50% + 14px)', transform: 'translateY(-50%)', fontSize: '16px', color: '#000000', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-passport"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="text"
                        placeholder="Select /Search Visa Type"
                        value={visaType ? visaTypesList.find(v => v.name === visaType)?.name || visaSearch : visaSearch}
                        onChange={(e) => {
                            if (!disableVisaType) {
                                setVisaSearch(e.target.value);
                                setVisaType('');
                                setShowVisaDropdown(true);
                            }
                        }}
                        disabled={disableVisaType}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500, backgroundColor: disableVisaType ? '#f5f5f5' : '#fff', cursor: disableVisaType ? 'not-allowed' : 'text', opacity: disableVisaType ? 0.7 : 1 }}
                        onFocus={(e: any) => {
                            if (!disableVisaType) {
                                setShowVisaDropdown(true);
                                e.currentTarget.style.borderColor = '#0499ff';
                                e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                            }
                        }}
                        onBlur={(e: any) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                    {showVisaDropdown && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '6px', background: '#fff', borderRadius: '6px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 100, maxHeight: '250px', overflowY: 'auto' }}>
                            {visaTypesList.filter(visa =>
                                visa.title.toLowerCase().includes(visaSearch.toLowerCase()) ||
                                visa.name.toLowerCase().includes(visaSearch.toLowerCase())
                            ).length > 0 ? (
                                visaTypesList.filter(visa =>
                                    visa.title.toLowerCase().includes(visaSearch.toLowerCase()) ||
                                    visa.name.toLowerCase().includes(visaSearch.toLowerCase())
                                ).map(visa => (
                                    <div
                                        key={visa.id}
                                        onClick={() => {
                                            setVisaType(visa.name);
                                            setVisaSearch('');
                                            setShowVisaDropdown(false);
                                        }}
                                        style={{ padding: '12px 16px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', fontSize: '13px', color: '#000000', transition: 'background 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9f9f9'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                    >
                                        <strong>{visa.name}</strong>
                                        <div style={{ fontSize: '11px', color: '#000000', marginTop: '2px' }}>{visa.title}</div>
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '12px', color: '#000000', fontSize: '13px', textAlign: 'center' }}>No visas found</div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Row 2: Travel Date and Number of Travelers - 2 columns */}
            <div className="ct-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px', alignItems: 'flex-start' }}>
                {/* Travel Date */}
                <div className="ct-field" style={{ width: '100%', position: 'relative' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: '#000000', marginBottom: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>DATES</label>
                    <div style={{ position: 'relative' }}>
                        <div className="ct-icon" style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', fontSize: '16px', color: '#000000', pointerEvents: 'none', zIndex: 5 }}>
                            <i className="fa fa-calendar"></i>
                        </div>
                        <input
                            className="ct-box"
                            type="date"
                            value={travelDate}
                            onChange={(e) => setTravelDate(e.target.value)}
                            style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500 }}
                            onFocus={(e: any) => {
                                e.currentTarget.style.borderColor = '#0499ff';
                                e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                            }}
                            onBlur={(e: any) => {
                                e.currentTarget.style.borderColor = '#ddd';
                                e.currentTarget.style.boxShadow = 'none';
                            }}
                        />
                    </div>
                </div>
                <div className="ct-field" style={{ width: '100%', position: 'relative' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: '#000000', marginBottom: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>TRAVELERS</label>
                    <span className="ct-icon ct-mobile-only"><i className="fa fa-users"></i></span>
                    <select
                        className="ct-box"
                        value={numberOfTravelers}
                        onChange={(e) => setNumberOfTravelers(parseInt(e.target.value))}
                        style={{ width: '100%', padding: '8px 12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', cursor: 'pointer', fontWeight: 500, transition: 'all 0.3s' }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                            <option key={n} value={n}>{n} Traveler{n > 1 ? 's' : ''}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Search Button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0px', marginTop: '6px' }}>
                <button
                    className="ct-search-btn"
                    onClick={handleVisaSearch}
                    style={{
                        background: '#0499ff',
                        color: '#fff',
                        border: 'none',
                        padding: '14px 120px',
                        borderRadius: '28px',
                        fontSize: '16px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        height: '50px',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: '0 8px 24px rgba(4, 153, 255, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: '280px'
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = '0 12px 32px rgba(4, 153, 255, 0.45)';
                        e.currentTarget.style.transform = 'translateY(-3px)';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = '0 8px 24px rgba(4, 153, 255, 0.35)';
                        e.currentTarget.style.transform = 'translateY(0)';
                    }}
                    onMouseDown={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px) scale(0.98)';
                    }}
                    onMouseUp={(e) => {
                        e.currentTarget.style.transform = 'translateY(-3px) scale(1)';
                    }}
                >
                    SEARCH VISAS
                </button>
            </div>

            <BookingModal
                isOpen={showBookingModal}
                onClose={handleCloseBookingModal}
                onSuccess={handleBookingSuccess}
                searchDetails={{
                    destinationCountry: countries.find((c: any) => c.code === destinationCountry)?.name || destinationCountry,
                    passportCountry: countries.find((c: any) => c.code === passportCountry)?.name || passportCountry,
                    visaType,
                    visaTypeId: visaTypesList.find((v: any) => v.name === visaType)?.id,
                    numberOfTravelers,
                    travelDate,
                }}
                serviceType="visa"
            />
        </div>
    );
}
