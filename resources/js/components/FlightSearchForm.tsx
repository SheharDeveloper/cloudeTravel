import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { router } from '@inertiajs/react';
import CalendarDateRangePicker from '@/components/CalendarDateRangePicker';
import BookingModal from '@/components/BookingModal';
import AirportLocationPicker, { airportLabel, emptyLocation, type LocCountry, type LocationValue } from '@/components/flight/AirportLocationPicker';

/** fromCountry, fromCountryCode, fromState, fromStateCode, fromAirport, fromAirportCode, fromAirportCity (same with "to") */
const locationDetails = (side: 'from' | 'to', loc: LocationValue) => ({
    [`${side}Country`]: loc.country?.countryName ?? loc.airport?.country_name ?? '',
    [`${side}CountryCode`]: loc.country?.countryCode ?? loc.airport?.country_code ?? '',
    [`${side}State`]: loc.state?.name ?? loc.airport?.region_name ?? '',
    [`${side}StateCode`]: loc.state?.code ?? loc.airport?.region_code ?? '',
    [`${side}Airport`]: loc.airport?.name ?? '',
    [`${side}AirportCode`]: loc.airport?.iata ?? '',
    [`${side}AirportCity`]: loc.airport?.city ?? '',
});

/** Multi city: one row per flight (2 to 6) */
type Leg = { from: LocationValue; to: LocationValue; date: string };
const MAX_LEGS = 6;
const MIN_LEGS = 2;
const newLeg = (from: LocationValue = emptyLocation): Leg => ({ from, to: emptyLocation, date: '' });

/** What a flight leg saves: airports (with country / state) and its date */
const legDetails = (l: Leg) => ({
    from: airportLabel(l.from.airport),
    to: airportLabel(l.to.airport),
    fromCity: l.from.airport?.iata ?? '',
    toCity: l.to.airport?.iata ?? '',
    ...locationDetails('from', l.from),
    ...locationDetails('to', l.to),
    departureDate: l.date,
});

const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Today as YYYY-MM-DD (local), the earliest day a flight can be picked */
const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A flight can't leave before the flight above it (or before today) */
const legMinDate = (legs: Leg[], i: number) => {
    for (let k = i - 1; k >= 0; k--) if (legs[k].date) return legs[k].date;
    return todayStr();
};

/** The theme's popup (same look as the booking popup) for search problems */
function SearchNotice({ message, onClose }: { message: string; onClose: () => void }) {
    useEffect(() => {
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') onClose(); };
        document.addEventListener('keydown', esc);
        return () => document.removeEventListener('keydown', esc);
    }, [onClose]);

    return createPortal(
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 10001 }} />
            <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10002, pointerEvents: 'none' }}>
                <div role="alertdialog" aria-modal="true" style={{ pointerEvents: 'auto', background: '#fff', borderRadius: '16px', padding: '32px 28px 24px', width: '90%', maxWidth: '420px', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', animation: 'searchNoticeUp 0.25s ease' }}>
                    <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#eef7ff', color: '#0499ff', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', fontSize: '24px' }}>
                        <i className="fa fa-plane"></i>
                    </div>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#000', margin: '0 0 8px' }}>Please check your search</h3>
                    <p style={{ fontSize: '14px', color: '#555', margin: '0 0 22px', lineHeight: 1.5 }}>{message}</p>
                    <button
                        type="button"
                        autoFocus
                        onClick={onClose}
                        style={{ background: '#0499ff', color: '#fff', border: 'none', borderRadius: '6px', padding: '10px 36px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                        onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 8px 16px rgba(4,153,255,0.3)')}
                        onMouseLeave={(e) => (e.currentTarget.style.boxShadow = 'none')}
                    >
                        OK
                    </button>
                </div>
            </div>
            <style>{`@keyframes searchNoticeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}`}</style>
        </>,
        document.body,
    );
}

/** A leg's Depart box (same style as the Dates box), with the theme's calendar */
function LegDateField({ value, onChange, minDate }: { value: string; onChange: (d: string) => void; minDate: string }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    return (
        <div ref={ref} className="ct-field" style={{ position: 'relative', width: '100%' }}>
            <label style={{ display: 'block', fontSize: '10px', color: '#000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Depart <span style={{ color: '#dc3545' }}>*</span>
            </label>
            <div
                className="ct-box"
                onClick={() => setOpen(!open)}
                style={{ display: 'flex', alignItems: 'center', height: '40px', border: `1px solid ${open ? '#0499ff' : '#ddd'}`, borderRadius: '6px', background: '#fff', cursor: 'pointer', padding: '0 12px', transition: 'all 0.3s' }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#0499ff')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = open ? '#0499ff' : '#ddd')}
            >
                <i className="fa fa-calendar ct-icon" style={{ fontSize: '16px', color: '#000000', marginRight: '12px' }}></i>
                <span style={{ flex: 1, fontSize: '13px', fontWeight: 600, color: '#000000' }}>{value ? fmtDate(value) : 'Departure'}</span>
                <i className="fa fa-chevron-down" style={{ fontSize: '14px', color: '#000000' }}></i>
            </div>
            {open && (
                // Kept inside the form's right edge (the calendar is centred on this box)
                <div className="ct-cal-wrap" style={{ position: 'absolute', top: '100%', right: 0, width: '520px', maxWidth: '92vw', height: 0 }}>
                    <CalendarDateRangePicker
                        departureDate={value}
                        returnDate=""
                        tripType="oneway"
                        minDate={minDate}
                        onDateChange={(d) => { onChange(d); if (d) setOpen(false); }}
                        onClose={() => setOpen(false)}
                    />
                </div>
            )}
        </div>
    );
}

interface FlightSearchFormProps {
    showDateRangePicker: boolean;
    setShowDateRangePicker: (show: boolean) => void;
    showTravellerModal: boolean;
    setShowTravellerModal: (show: boolean) => void;
}

export default function FlightSearchForm({
    showDateRangePicker,
    setShowDateRangePicker,
    showTravellerModal,
    setShowTravellerModal
}: FlightSearchFormProps) {
    const [tripType, setTripType] = useState('oneway');
    const [adults, setAdults] = useState(1);
    const [children, setChildren] = useState(0);
    const [infants, setInfants] = useState(0);
    const [selectedClass, setSelectedClass] = useState('Economy');
    // From / To: Country → State → Airport (the airport's IATA code is what's searched)
    const [fromLoc, setFromLoc] = useState<LocationValue>(emptyLocation);
    const [toLoc, setToLoc] = useState<LocationValue>(emptyLocation);
    const fromCity = fromLoc.airport?.iata ?? '';
    const toCity = toLoc.airport?.iata ?? '';
    const [departureDate, setDepartureDate] = useState('');
    const [returnDate, setReturnDate] = useState('');
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [isFlexibleDates, setIsFlexibleDates] = useState(false);
    const [directOnly, setDirectOnly] = useState(false);
    const [countries, setCountries] = useState<LocCountry[]>([]);
    const [loadingCountries, setLoadingCountries] = useState(true);
    // Multi city flights (2 to 6)
    const [legs, setLegs] = useState<Leg[]>([newLeg(), newLeg()]);
    const isMulti = tripType === 'multicity';

    const [notice, setNotice] = useState<string | null>(null);
    const setLeg = (i: number, patch: Partial<Leg>) => setLegs((all) => all.map((l, k) => {
        if (k === i) return { ...l, ...patch };
        let next = l;
        // A flight's To becomes the next flight's From (if that is still empty)
        if (k === i + 1 && patch.to?.airport && !l.from.airport) next = { ...next, from: patch.to };
        // A later flight dated before this one's new date has to be picked again
        if (k > i && patch.date && next.date && next.date < patch.date) next = { ...next, date: '' };
        return next;
    }));
    const addLeg = () => setLegs((all) => (all.length >= MAX_LEGS ? all : [...all, newLeg(all[all.length - 1]?.to ?? emptyLocation)]));
    const removeLeg = (i: number) => setLegs((all) => (all.length <= MIN_LEGS ? all : all.filter((_, k) => k !== i)));

    const chooseMultiCity = () => {
        // The one-way search so far becomes Flight 1
        if (tripType !== 'multicity' && (fromLoc.airport || toLoc.airport || departureDate) && !legs[0].from.airport && !legs[0].to.airport) {
            setLegs((all) => [{ from: fromLoc, to: toLoc, date: departureDate }, { ...all[1], from: all[1].from.airport ? all[1].from : toLoc }, ...all.slice(2)]);
        }
        setTripType('multicity');
        setShowDateRangePicker(false);
    };

    const calendarRef = useRef<HTMLDivElement>(null);
    const travellerRef = useRef<HTMLDivElement>(null);

    // Countries (with flags) from our database, same list as the visa search
    useEffect(() => {
        fetch('/api/locations/countries', { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : []))
            .then(setCountries)
            .catch(() => setCountries([]))
            .finally(() => setLoadingCountries(false));
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (calendarRef.current && !calendarRef.current.contains(event.target as Node)) {
                setShowDateRangePicker(false);
            }
            if (travellerRef.current && !travellerRef.current.contains(event.target as Node)) {
                setShowTravellerModal(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleFlightSearch = () => {
        if (isMulti) {
            for (let i = 0; i < legs.length; i++) {
                const l = legs[i];
                if (!l.from.airport || !l.to.airport || !l.date) {
                    setNotice(`Please choose the From and To airports and the date of Flight ${i + 1}`);
                    return;
                }
                if (l.from.airport.iata === l.to.airport.iata) {
                    setNotice(`Flight ${i + 1}: From and To are the same airport (${l.from.airport.iata}). Please choose a different To airport.`);
                    return;
                }
                if (i > 0 && l.date < legs[i - 1].date) {
                    setNotice(`Flight ${i + 1} can't depart before Flight ${i} (${fmtDate(legs[i - 1].date)}). Please choose a later date.`);
                    return;
                }
            }
            setShowBookingModal(true);
            return;
        }
        if (!fromCity || !toCity || !departureDate) {
            setNotice('Please choose the From and To airports and the departure date');
            return;
        }
        if (fromCity === toCity) {
            setNotice(`From and To are the same airport (${fromCity}). Please choose a different To airport.`);
            return;
        }

        // For round trip, auto-populate return date if not selected
        if (tripType === 'roundtrip' && !returnDate) {
            const depDate = new Date(departureDate);
            const retDate = new Date(depDate);
            retDate.setDate(retDate.getDate() + 3);
            setReturnDate(retDate.toISOString().split('T')[0]);
        }

        setShowBookingModal(true);
    };

    const handleCloseBookingModal = () => {
        setShowBookingModal(false);
        setShowDateRangePicker(false);
        setShowTravellerModal(false);
    };

    const handleBookingSuccess = () => {
        setFromLoc(emptyLocation);
        setToLoc(emptyLocation);
        setLegs([newLeg(), newLeg()]);
        setDepartureDate('');
        setReturnDate('');
        setTripType('oneway');
        setShowDateRangePicker(false);
        setShowTravellerModal(false);
    };

    return (
        <div className="flight-search-form">
            {/* Trip Type Toggle */}
            <div className="trip-type-buttons" style={{ display: 'flex', gap: '10px', marginBottom: '16px', paddingBottom: '0px', borderBottom: 'none' }}>
                <button
                    onClick={() => setTripType('oneway')}
                    className="trip-type-btn"
                    style={{
                        background: tripType === 'oneway' ? '#0499ff' : '#fff',
                        color: tripType === 'oneway' ? '#ffffff' : '#000000',
                        border: `2px solid ${tripType === 'oneway' ? '#0499ff' : '#ddd'}`,
                        padding: '10px 20px',
                        borderRadius: '24px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: tripType === 'oneway' ? '0 4px 12px rgba(4, 153, 255, 0.2)' : 'none'
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        if (tripType !== 'oneway') {
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        if (tripType !== 'oneway') {
                            e.currentTarget.style.boxShadow = 'none';
                        }
                    }}
                >
                    One Way
                </button>
                <button
                    onClick={() => setTripType('roundtrip')}
                    className="trip-type-btn"
                    style={{
                        background: tripType === 'roundtrip' ? '#0499ff' : '#fff',
                        color: tripType === 'roundtrip' ? '#ffffff' : '#000000',
                        border: `2px solid ${tripType === 'roundtrip' ? '#0499ff' : '#ddd'}`,
                        padding: '10px 20px',
                        borderRadius: '24px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: tripType === 'roundtrip' ? '0 4px 12px rgba(4, 153, 255, 0.2)' : 'none'
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        if (tripType !== 'roundtrip') {
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        if (tripType !== 'roundtrip') {
                            e.currentTarget.style.boxShadow = 'none';
                        }
                    }}
                >
                    Round Trip
                </button>
                <button
                    onClick={chooseMultiCity}
                    className="trip-type-btn"
                    style={{
                        background: isMulti ? '#0499ff' : '#fff',
                        color: isMulti ? '#ffffff' : '#000000',
                        border: `2px solid ${isMulti ? '#0499ff' : '#ddd'}`,
                        padding: '10px 20px',
                        borderRadius: '24px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: isMulti ? '0 4px 12px rgba(4, 153, 255, 0.2)' : 'none'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
                >
                    Multi City
                </button>
            </div>

            {/* Multi city: Flight 1…6, each From / To / Depart */}
            {isMulti && (
                <div style={{ marginBottom: '8px' }}>
                    {legs.map((leg, i) => (
                        <div key={i} style={{ paddingBottom: '14px', marginBottom: '14px', borderBottom: '1px solid #eee' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#333' }}>Flight {i + 1}</span>
                                {i >= MIN_LEGS && (
                                    <button
                                        type="button"
                                        className="ct-auto-w"
                                        onClick={() => removeLeg(i)}
                                        style={{ background: 'none', border: 'none', color: '#dc3545', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: '5px', textTransform: 'uppercase', letterSpacing: '0.4px' }}
                                    >
                                        <i className="fa fa-trash"></i> Remove flight
                                    </button>
                                )}
                            </div>
                            <div className="flight-multicity-leg ct-row ct-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', alignItems: 'flex-start' }}>
                                <AirportLocationPicker title="From" countries={countries} value={leg.from} onChange={(v) => setLeg(i, { from: v })} />
                                <AirportLocationPicker title="To" countries={countries} value={leg.to} onChange={(v) => setLeg(i, { to: v })} />
                                <LegDateField value={leg.date} minDate={legMinDate(legs, i)} onChange={(d) => setLeg(i, { date: d })} />
                            </div>
                        </div>
                    ))}
                    {legs.length < MAX_LEGS ? (
                        <button
                            type="button"
                            onClick={addLeg}
                            style={{ background: '#fff', border: '1px dashed #0499ff', color: '#0499ff', borderRadius: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = '#eef7ff')}
                            onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
                        >
                            <i className="fa fa-plus"></i> Add another flight <span style={{ color: '#999', fontWeight: 500 }}>({legs.length}/{MAX_LEGS})</span>
                        </button>
                    ) : (
                        <span style={{ fontSize: '12px', color: '#999' }}>Up to {MAX_LEGS} flights can be added.</span>
                    )}
                    <style>{`@media (max-width: 767px){ .flight-multicity-leg{ grid-template-columns: 1fr !important; } }`}</style>
                </div>
            )}

            {/* Row 1: From, Swap, To — each Country → State → Airport */}
            {!isMulti && (
            <div className="flight-search-row1 ct-row ct-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '50px', marginBottom: '20px', alignItems: 'flex-start', position: 'relative' }}>
                <AirportLocationPicker title="From" countries={countries} loadingCountries={loadingCountries} value={fromLoc} onChange={setFromLoc} />
                <AirportLocationPicker title="To" countries={countries} loadingCountries={loadingCountries} value={toLoc} onChange={setToLoc} />

                {/* SWAP BUTTON - between the two */}
                <button
                    type="button"
                    className="flying-from-swap ct-swap"
                    title="Swap From and To"
                    onClick={() => { const from = fromLoc; setFromLoc(toLoc); setToLoc(from); }}
                    style={{ position: 'absolute', top: 'calc(50% + 9px)', left: '50%', transform: 'translateX(-50%) translateY(-50%)', background: '#fff', border: '1px solid #ddd', borderRadius: '50%', cursor: 'pointer', fontSize: '15px', color: '#0499ff', transition: 'all 0.3s ease', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '34px', width: '34px', zIndex: 15, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#eef7ff'; e.currentTarget.style.borderColor = '#0499ff'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#ddd'; }}
                >⇄</button>
            </div>
            )}

            {/* Row 2: Date(s) and Travellers (multi city: each flight has its own date) */}
            <div className="flight-search-row2 ct-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '50px', marginBottom: '16px', alignItems: 'flex-start', marginTop: '8px' }}>
                {/* Combined Date Range Picker */}
                <div ref={calendarRef} className="ct-field" style={{ width: '100%', position: 'relative', ...(isMulti ? { display: 'none' } : {}) }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>DATES</label>
                    <div
                        className="ct-box"
                        onClick={() => {
                            setShowDateRangePicker(!showDateRangePicker);
                            if (!showDateRangePicker) setShowTravellerModal(false);
                        }}
                        style={{ display: 'flex', alignItems: 'center', height: '40px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', transition: 'all 0.3s', cursor: 'pointer', padding: '0 12px' }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255, 107, 53, 0.1)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    >
                        {/* Calendar Icon */}
                        <div className="ct-icon" style={{ fontSize: '16px', color: '#000000', marginRight: '12px', display: 'flex', alignItems: 'center' }}>
                            <i className="fa fa-calendar"></i>
                        </div>

                        {/* Departure Date */}
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                            <div style={{ fontSize: '13px', color: '#000000', fontWeight: 600 }}>
                                {departureDate ? new Date(departureDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Departure'}
                            </div>
                        </div>

                        {/* Divider */}
                        {tripType === 'roundtrip' && (
                            <div style={{ width: '1px', height: '30px', backgroundColor: '#e0e0e0', margin: '0 12px' }}></div>
                        )}

                        {/* Return Date (only for Round Trip) */}
                        {tripType === 'roundtrip' && (
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                                <div style={{ fontSize: '13px', color: '#000000', fontWeight: 600 }}>
                                    {returnDate ? new Date(returnDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Return'}
                                </div>
                            </div>
                        )}

                        {/* Chevron Icon */}
                        <div style={{ fontSize: '14px', color: '#000000', marginLeft: '12px', display: 'flex', alignItems: 'center' }}>
                            <i className="fa fa-chevron-down"></i>
                        </div>
                    </div>

                    {/* Calendar Date Range Picker */}
                    {showDateRangePicker && (
                        <CalendarDateRangePicker
                            departureDate={departureDate}
                            returnDate={returnDate}
                            tripType={tripType as 'oneway' | 'roundtrip'}
                            minDate={todayStr()}
                            onDateChange={(departure, returnDateStr) => {
                                setDepartureDate(departure);
                                setReturnDate(returnDateStr);
                            }}
                            onClose={() => setShowDateRangePicker(false)}
                        />
                    )}
                </div>

                {/* Travellers & Class */}
                <div ref={travellerRef} className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>TRAVELERS</label>
                    <div
                        className="ct-box"
                        onClick={() => {
                            setShowTravellerModal(!showTravellerModal);
                            if (!showTravellerModal) setShowDateRangePicker(false);
                        }}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '40px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', padding: '0 12px', cursor: 'pointer', transition: 'all 0.3s' }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255, 107, 53, 0.1)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    >
                        <span className="ct-icon ct-mobile-only"><i className="fa fa-user"></i></span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ fontSize: '12px', color: '#333', fontWeight: 600 }}>
                                {adults > 0 ? `${adults} Adult${adults > 1 ? 's' : ''}` : '0 Adults'} • {selectedClass}
                            </div>
                            <div style={{ fontSize: '12px', color: '#999' }}>
                                {children > 0 || infants > 0 ? `${children} Child${children !== 1 ? 'ren' : ''}, ${infants} Infant${infants !== 1 ? 's' : ''}` : 'No children'}
                            </div>
                        </div>
                        <div style={{ fontSize: '12px', color: '#666' }}>
                            <i className="fa fa-chevron-down"></i>
                        </div>
                    </div>
                    {/* TRAVELLER DROPDOWN */}
                    {showTravellerModal && (
                        <div style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: '12px', background: '#fff', width: 'clamp(320px, 90vw, 480px)', maxHeight: '650px', overflowY: 'auto', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 48px rgba(0,0,0,.3)', zIndex: 9999, border: '1px solid #e0e0e0' }}>
                            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#333', marginBottom: '18px' }}>Travellers</h3>

                            {/* Adults */}
                            <div style={{ marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid #f0f0f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div>
                                        <p style={{ fontSize: '14px', color: '#333', margin: 0, fontWeight: 600 }}>Adults</p>
                                        <p style={{ fontSize: '11px', color: '#999', margin: '4px 0 0 0' }}>12 yrs or above</p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <button onClick={() => setAdults(Math.max(1, adults - 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
                                        <span style={{ fontSize: '16px', fontWeight: 600, color: '#333', minWidth: '24px', textAlign: 'center' }}>{adults}</span>
                                        <button onClick={() => setAdults(Math.min(9, adults + 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                                    </div>
                                </div>
                            </div>

                            {/* Children */}
                            <div style={{ marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid #f0f0f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div>
                                        <p style={{ fontSize: '14px', color: '#333', margin: 0, fontWeight: 600 }}>Children</p>
                                        <p style={{ fontSize: '11px', color: '#999', margin: '4px 0 0 0' }}>2 - 12 yrs</p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <button onClick={() => setChildren(Math.max(0, children - 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
                                        <span style={{ fontSize: '16px', fontWeight: 600, color: '#333', minWidth: '24px', textAlign: 'center' }}>{children}</span>
                                        <button onClick={() => setChildren(Math.min(8, children + 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                                    </div>
                                </div>
                            </div>

                            {/* Infants */}
                            <div style={{ marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid #f0f0f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div>
                                        <p style={{ fontSize: '14px', color: '#333', margin: 0, fontWeight: 600 }}>Infants</p>
                                        <p style={{ fontSize: '11px', color: '#999', margin: '4px 0 0 0' }}>0 - 2 yrs</p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <button onClick={() => setInfants(Math.max(0, infants - 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
                                        <span style={{ fontSize: '16px', fontWeight: 600, color: '#333', minWidth: '24px', textAlign: 'center' }}>{infants}</span>
                                        <button onClick={() => setInfants(Math.min(4, infants + 1))} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '36px', height: '36px', borderRadius: '4px', cursor: 'pointer', fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                                    </div>
                                </div>
                            </div>

                            {/* Group Booking Message */}
                            {adults + children + infants >= 9 && (
                                <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '6px', marginBottom: '18px', marginTop: '15px' }}>
                                    <p style={{ fontSize: '11px', color: '#333', margin: 0 }}>👥 Planning a trip for more than 9 travellers? <span style={{ color: '#0499ff', fontWeight: 600, cursor: 'pointer' }}>Create Group Booking</span></p>
                                </div>
                            )}

                            {/* Class Selection */}
                            <div style={{ marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid #f0f0f0' }}>
                                <p style={{ fontSize: '11px', color: '#666', marginBottom: '12px', fontWeight: 600 }}>Cabin Class</p>
                                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                                    {['Economy', 'Premium Economy', 'Business'].map(cls => (
                                        <button
                                            key={cls}
                                            onClick={() => setSelectedClass(cls)}
                                            style={{
                                                flex: 1,
                                                padding: '12px 16px',
                                                background: selectedClass === cls ? '#0499ff' : '#fff',
                                                color: selectedClass === cls ? '#fff' : '#333',
                                                border: selectedClass === cls ? 'none' : '1px solid #ddd',
                                                borderRadius: '6px',
                                                cursor: 'pointer',
                                                fontSize: '13px',
                                                fontWeight: selectedClass === cls ? 700 : 500,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '6px',
                                                transition: 'all 0.2s ease',
                                                minHeight: '40px'
                                            }}
                                            onMouseEnter={(e) => {
                                                if (selectedClass !== cls) {
                                                    e.currentTarget.style.borderColor = '#0499ff';
                                                    e.currentTarget.style.transform = 'translateY(-2px)';
                                                }
                                            }}
                                            onMouseLeave={(e) => {
                                                if (selectedClass !== cls) {
                                                    e.currentTarget.style.borderColor = '#ddd';
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                }
                                            }}
                                        >
                                            {cls}
                                            {selectedClass === cls && <span>✓</span>}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Total Travellers */}
                            <div style={{ textAlign: 'center', padding: '16px 0', borderTop: '1px solid #e0e0e0', marginBottom: '16px' }}>
                                <p style={{ fontSize: '14px', fontWeight: 600, color: '#333', margin: 0 }}>
                                    {adults + children + infants} traveller{adults + children + infants !== 1 ? 's' : ''} selected
                                </p>
                            </div>

                            {/* Done Button */}
                            <button onClick={() => setShowTravellerModal(false)} style={{ background: '#0499ff', color: '#fff', border: 'none', width: '100%', padding: '12px', borderRadius: '6px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>Apply</button>
                        </div>
                    )}
                </div>
            </div>

            {/* Flexible Dates + Direct flights only */}
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: '28px', rowGap: '10px', marginBottom: '16px', marginTop: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                        type="checkbox"
                        id="flexible-dates"
                        checked={isFlexibleDates}
                        onChange={(e) => setIsFlexibleDates(e.target.checked)}
                        style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#0499ff' }}
                    />
                    <label htmlFor="flexible-dates" style={{ fontSize: '14px', color: '#333', fontWeight: 500, cursor: 'pointer', margin: 0 }}>
                        I'm flexible with dates ±3 days
                    </label>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                        type="checkbox"
                        id="direct-only"
                        checked={directOnly}
                        onChange={(e) => setDirectOnly(e.target.checked)}
                        style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#0499ff' }}
                    />
                    <label htmlFor="direct-only" style={{ fontSize: '14px', color: '#333', fontWeight: 500, cursor: 'pointer', margin: 0 }}>
                        Direct flights only
                    </label>
                </div>
            </div>

            {/* Search Button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0px', marginTop: '6px' }}>
                <button
                    className="search-flights-btn ct-search-btn"
                    onClick={handleFlightSearch}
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
                        boxShadow: '0 8px 24px rgba(255, 107, 53, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: '280px'
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = '0 12px 32px rgba(255, 107, 53, 0.45)';
                        e.currentTarget.style.transform = 'translateY(-3px)';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = '0 8px 24px rgba(255, 107, 53, 0.35)';
                        e.currentTarget.style.transform = 'translateY(0)';
                    }}
                    onMouseDown={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px) scale(0.98)';
                    }}
                    onMouseUp={(e) => {
                        e.currentTarget.style.transform = 'translateY(-3px) scale(1)';
                    }}
                >
                    SEARCH FLIGHTS
                </button>
            </div>

            {/* Search problems: the theme's popup instead of the browser alert */}
            {notice && <SearchNotice message={notice} onClose={() => setNotice(null)} />}

            {/* Booking Modal */}
            <BookingModal
                isOpen={showBookingModal}
                onClose={handleCloseBookingModal}
                onSuccess={handleBookingSuccess}
                searchDetails={isMulti ? {
                    // Multi city: every flight; the top fields are the first departure and last arrival
                    ...legDetails({ from: legs[0].from, to: legs[legs.length - 1].to, date: legs[0].date }),
                    legs: legs.map(legDetails),
                    departure: legs[0].date,
                    returnDate: '',
                    adults,
                    children,
                    infants,
                    selectedClass,
                    class: selectedClass,
                    tripType,
                    isFlexibleDates,
                    directOnly
                } : {
                    fromCity,
                    toCity,
                    departureDate,
                    returnDate: tripType === 'roundtrip' ? returnDate : '',
                    adults,
                    children,
                    infants,
                    selectedClass,
                    from: airportLabel(fromLoc.airport),
                    to: airportLabel(toLoc.airport),
                    // Country → State → Airport of each side (shown in the popup, saved with the booking)
                    ...locationDetails('from', fromLoc),
                    ...locationDetails('to', toLoc),
                    departure: departureDate,
                    return: returnDate,
                    class: selectedClass,
                    tripType,
                    isFlexibleDates,
                    directOnly
                }}
                serviceType="flight"
            />
        </div>
    );
}
