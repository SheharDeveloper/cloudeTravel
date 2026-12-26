import { useState, useRef, useEffect } from 'react';
import BookingModal from '@/components/BookingModal';

export default function AirportTransportForm(): React.ReactElement {
    const [tripType, setTripType] = useState('oneway');
    const [pickupAirport, setPickupAirport] = useState('');
    const [pickupSearch, setPickupSearch] = useState('');
    const [destinationLocation, setDestinationLocation] = useState('');
    const [destinationSearch, setDestinationSearch] = useState('');
    const [pickupDate, setPickupDate] = useState('');
    const [pickupTime, setPickupTime] = useState('12:00');
    const [returnDate, setReturnDate] = useState('');
    const [returnTime, setReturnTime] = useState('12:00');
    const [returnPickupLocation, setReturnPickupLocation] = useState('');
    const [returnDestinationLocation, setReturnDestinationLocation] = useState('');
    const [passengers, setPassengers] = useState(1);
    const [showPickupDropdown, setShowPickupDropdown] = useState(false);
    const [showDestinationDropdown, setShowDestinationDropdown] = useState(false);
    const [showBookingModal, setShowBookingModal] = useState(false);

    const pickupRef = useRef<HTMLDivElement>(null);
    const destinationRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (pickupRef.current && !pickupRef.current.contains(event.target as Node)) {
                setShowPickupDropdown(false);
            }
            if (destinationRef.current && !destinationRef.current.contains(event.target as Node)) {
                setShowDestinationDropdown(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const airportList = [
        { code: 'LON', name: 'London - Heathrow Airport' },
        { code: 'LGW', name: 'London - Gatwick Airport' },
        { code: 'JFK', name: 'New York - JFK Airport' },
        { code: 'LAX', name: 'Los Angeles - LAX Airport' },
        { code: 'CDG', name: 'Paris - Charles de Gaulle' },
        { code: 'DXB', name: 'Dubai - International Airport' },
        { code: 'SIN', name: 'Singapore - Changi Airport' },
        { code: 'HND', name: 'Tokyo - Haneda Airport' },
    ];

    const locationList = [
        'Downtown City Center',
        'Hotel Zone',
        'Business District',
        'Airport Terminal',
        'Railway Station',
        'Shopping Mall',
        'Beach Resort',
        'Convention Center',
    ];

    const filterAirports = (search: string) => {
        if (!search) return airportList;
        return airportList.filter(airport =>
            airport.code.toLowerCase().includes(search.toLowerCase()) ||
            airport.name.toLowerCase().includes(search.toLowerCase())
        );
    };

    const filterLocations = (search: string) => {
        if (!search) return locationList;
        return locationList.filter(location =>
            location.toLowerCase().includes(search.toLowerCase())
        );
    };

    const handleSearch = () => {
        if (!pickupAirport || !destinationLocation || !pickupDate) {
            alert('Please fill in all required fields');
            return;
        }

        setShowBookingModal(true);
    };

    const handleCloseBookingModal = () => {
        setShowBookingModal(false);
    };

    const handleBookingSuccess = () => {
        setPickupAirport('');
        setDestinationLocation('');
        setPickupDate('');
        setPickupTime('12:00');
        setReturnDate('');
        setReturnTime('12:00');
        setReturnPickupLocation('');
        setReturnDestinationLocation('');
        setPassengers(1);
    };

    return (
        <div>
            {/* Trip Type Toggle */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', paddingBottom: '0px', borderBottom: 'none' }}>
                <button
                    onClick={() => setTripType('oneway')}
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
                        if (tripType !== 'oneway') {
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.transform = 'translateY(0)';
                    }}
                >
                    One Way
                </button>
                <button
                    onClick={() => setTripType('return')}
                    style={{
                        background: tripType === 'return' ? '#0499ff' : '#fff',
                        color: tripType === 'return' ? '#ffffff' : '#000000',
                        border: `2px solid ${tripType === 'return' ? '#0499ff' : '#ddd'}`,
                        padding: '10px 20px',
                        borderRadius: '24px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: tripType === 'return' ? '0 4px 12px rgba(4, 153, 255, 0.2)' : 'none'
                    }}
                    onMouseEnter={(e) => {
                        if (tripType !== 'return') {
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.transform = 'translateY(0)';
                    }}
                >
                    Return
                </button>
            </div>

            {/* Row 1: Airport & Location */}
            <div className="ct-row ct-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '56px', marginBottom: '14px', alignItems: 'flex-start', position: 'relative' }}>
                {/* Pickup Airport */}
                <div ref={pickupRef} className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        FROM
                    </label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-plane"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="text"
                        placeholder='Pick-up location'
                        value={pickupAirport ? `${airportList.find(a => a.code === pickupAirport)?.code} - ${airportList.find(a => a.code === pickupAirport)?.name}` : pickupSearch}
                        onChange={(e) => {
                            setPickupSearch(e.target.value);
                            setPickupAirport('');
                            setShowPickupDropdown(true);
                        }}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
                        onFocus={(e) => {
                            setShowPickupDropdown(true);
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                    {showPickupDropdown && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '6px', background: '#fff', borderRadius: '6px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 100, maxHeight: '200px', overflowY: 'auto' }}>
                            {filterAirports(pickupSearch).length > 0 ? (
                                filterAirports(pickupSearch).map(airport => (
                                    <div
                                        key={airport.code}
                                        onClick={() => {
                                            setPickupAirport(airport.code);
                                            setPickupSearch('');
                                            setShowPickupDropdown(false);
                                        }}
                                        style={{ padding: '12px 12px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', fontSize: '13px', color: '#000000', transition: 'background 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9f9f9'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                    >
                                        <strong>{airport.code}</strong> - {airport.name}
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '12px', color: '#000000', fontSize: '13px', textAlign: 'center' }}>No airports found</div>
                            )}
                        </div>
                    )}
                </div>

                {/* Drop-off Location */}
                <div ref={destinationRef} className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        TO
                    </label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-map-marker"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="text"
                        placeholder='Drop-off location'
                        value={destinationLocation || destinationSearch}
                        onChange={(e) => {
                            setDestinationSearch(e.target.value);
                            setDestinationLocation('');
                            setShowDestinationDropdown(true);
                        }}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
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
                            {filterLocations(destinationSearch).length > 0 ? (
                                filterLocations(destinationSearch).map(location => (
                                    <div
                                        key={location}
                                        onClick={() => {
                                            setDestinationLocation(location);
                                            setDestinationSearch('');
                                            setShowDestinationDropdown(false);
                                        }}
                                        style={{ padding: '12px 12px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', fontSize: '13px', color: '#000000', transition: 'background 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9f9f9'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                    >
                                        {location}
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '12px', color: '#000000', fontSize: '13px', textAlign: 'center' }}>No locations found</div>
                            )}
                        </div>
                    )}
                </div>

                {/* Swap Button - Centered between FROM and TO */}
                <button
                    className="ct-swap"
                    onClick={() => {
                        const temp = pickupAirport;
                        setPickupAirport(destinationLocation as any);
                        setDestinationLocation(temp as any);
                    }}
                    style={{ position: 'absolute', top: 'calc(50% + 7px)', left: '50%', transform: 'translateX(-50%) translateY(-50%)', background: '#fff', border: '1px solid #ddd', borderRadius: '50%', cursor: 'pointer', fontSize: '13px', transition: 'all 0.3s ease', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '36px', width: '36px', zIndex: 15, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#fff';
                        e.currentTarget.style.borderColor = '#0499ff';
                        e.currentTarget.style.boxShadow = '0 4px 16px rgba(4,153,255,0.2)';
                        e.currentTarget.style.transform = 'translateX(-50%) translateY(-50%) scale(1.1)';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = '#fff';
                        e.currentTarget.style.borderColor = '#ddd';
                        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                        e.currentTarget.style.transform = 'translateX(-50%) translateY(-50%) scale(1)';
                    }}
                >⇄</button>
            </div>

            {/* Row 2: Date, Time & Passengers */}
            <div className="ct-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '14px', alignItems: 'flex-start' }}>
                {/* Pickup Date */}
                <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>DATES</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-calendar"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="date"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', cursor: 'pointer', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                </div>

                {/* Pickup Time */}
                <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>TIME</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-clock-o"></i>
                    </div>
                    <input
                        className="ct-box"
                        type="time"
                        value={pickupTime}
                        onChange={(e) => setPickupTime(e.target.value)}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', cursor: 'pointer', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    />
                </div>

                {/* Passengers */}
                <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>TRAVELERS</label>
                    <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                        <i className="fa fa-users"></i>
                    </div>
                    <select
                        className="ct-box"
                        value={passengers}
                        onChange={(e) => setPassengers(parseInt(e.target.value))}
                        style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', cursor: 'pointer', backgroundColor: '#fff', transition: 'all 0.3s', fontWeight: 500 }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                            <option key={n} value={n}>{n} Passenger{n > 1 ? 's' : ''}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Return Trip Section - Only show for Return trips */}
            {tripType === 'return' && (
                <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '2px solid #f0f0f0' }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '16px' }}>Return Trip</h4>

                    {/* Return Row 1: Return Locations */}
                    <div className="ct-row ct-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '56px', marginBottom: '14px', alignItems: 'flex-start', position: 'relative' }}>
                        {/* Return Pickup Location - Auto-filled from outbound drop-off */}
                        <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                            <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>RETURN FROM</label>
                            <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                                <i className="fa fa-map-marker"></i>
                            </div>
                            <input
                                className="ct-box"
                                type="text"
                                placeholder='Return pick-up location'
                                value={returnPickupLocation || destinationLocation}
                                onChange={(e) => setReturnPickupLocation(e.target.value)}
                                disabled={!destinationLocation}
                                style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'border-color 0.3s', backgroundColor: !destinationLocation ? '#f9f9f9' : '#fff', cursor: !destinationLocation ? 'not-allowed' : 'text' }}
                            />
                            {!destinationLocation && <span style={{ fontSize: '11px', color: '#000000' }}>Select drop-off location first</span>}
                        </div>

                        {/* Return Drop-off Location - Auto-filled from outbound pickup */}
                        <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                            <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>RETURN TO</label>
                            <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                                <i className="fa fa-map-marker"></i>
                            </div>
                            <input
                                className="ct-box"
                                type="text"
                                placeholder='Return drop-off location'
                                value={returnDestinationLocation || pickupAirport}
                                onChange={(e) => setReturnDestinationLocation(e.target.value)}
                                disabled={!pickupAirport}
                                style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'border-color 0.3s', backgroundColor: !pickupAirport ? '#f9f9f9' : '#fff', cursor: !pickupAirport ? 'not-allowed' : 'text' }}
                            />
                            {!pickupAirport && <span style={{ fontSize: '11px', color: '#000000' }}>Select pick-up location first</span>}
                        </div>
                    </div>

                    {/* Return Row 2: Return Date & Time */}
                    <div className="ct-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '14px', alignItems: 'flex-start' }}>
                        {/* Return Date */}
                        <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                            <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>RETURN WHEN</label>
                            <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                                <i className="fa fa-calendar"></i>
                            </div>
                            <input
                                className="ct-box"
                                type="date"
                                value={returnDate}
                                onChange={(e) => setReturnDate(e.target.value)}
                                style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', cursor: 'pointer', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                            />
                        </div>

                        {/* Return Time */}
                        <div className="ct-field" style={{ position: 'relative', width: '100%' }}>
                            <label style={{ display: 'block', fontSize: '10px', color: '#000000', marginBottom: '4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>RETURN TIME</label>
                            <div className="ct-icon" style={{ position: 'absolute', left: '12px', top: '65%', transform: 'translateY(-50%)', fontSize: '13px', color: '#999', pointerEvents: 'none', zIndex: 5 }}>
                                <i className="fa fa-clock-o"></i>
                            </div>
                            <input
                                className="ct-box"
                                type="time"
                                value={returnTime}
                                onChange={(e) => setReturnTime(e.target.value)}
                                style={{ width: '100%', padding: '8px 12px 8px 40px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '13px', height: '40px', boxSizing: 'border-box', transition: 'all 0.3s', cursor: 'pointer', fontWeight: 500, lineHeight: '24px', verticalAlign: 'middle' }}
                        onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#0499ff';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(4, 153, 255, 0.1)';
                        }}
                        onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#ddd';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Search Button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}>
                <button
                    className="ct-search-btn"
                    onClick={handleSearch}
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
                    SEARCH
                </button>
            </div>

            {/* Booking Modal */}
            <BookingModal
                isOpen={showBookingModal}
                onClose={handleCloseBookingModal}
                onSuccess={handleBookingSuccess}
                searchDetails={{
                    tripType,
                    pickupAirport: pickupAirport ? `${pickupAirport} - ${airportList.find(a => a.code === pickupAirport)?.name}` : '',
                    destinationLocation,
                    pickupDate,
                    pickupTime,
                    returnDate: tripType === 'return' ? returnDate : undefined,
                    returnTime: tripType === 'return' ? returnTime : undefined,
                    returnPickupLocation: tripType === 'return' ? (returnPickupLocation || destinationLocation) : undefined,
                    returnDestinationLocation: tripType === 'return' ? (returnDestinationLocation || (pickupAirport ? `${pickupAirport} - ${airportList.find(a => a.code === pickupAirport)?.name}` : '')) : undefined,
                    passengers,
                }}
                serviceType="airport-transfer"
            />
        </div>
    );
}
