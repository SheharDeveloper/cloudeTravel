import { Fragment, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface BookingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    searchDetails: {
        fromCity?: string;
        toCity?: string;
        hotelCity?: string;
        destinationCountry?: string;
        adults?: number;
        children?: number;
        infants?: number;
        checkInDate?: string;
        checkOutDate?: string;
        departureDate?: string;
        returnDate?: string;
        tripType?: string;
        selectedClass?: string;
        [key: string]: any;
    };
    serviceType: 'flight' | 'hotel' | 'visa' | 'package' | 'airport-transfer';
}

export default function BookingModal({ isOpen, onClose, onSuccess, searchDetails, serviceType }: BookingModalProps) {
    const [submitted, setSubmitted] = useState(false);
    const [formData, setFormData] = useState({ firstName: '', email: '', countryCode: '1', phone: '' });
    const [errors, setErrors] = useState<any>({});

    const handleInputChange = (e: any) => {
        const { name, value } = e.target;
        setFormData((prev: any) => ({ ...prev, [name]: value }));
        // Clear error for this field when user starts typing
        if (errors[name]) {
            setErrors((prev: any) => ({ ...prev, [name]: '' }));
        }
    };

    const validateForm = () => {
        const newErrors: any = {};

        // First Name validation
        if (!formData.firstName || formData.firstName.trim() === '') {
            newErrors.firstName = 'First name is required';
        } else if (formData.firstName.length < 2) {
            newErrors.firstName = 'First name must be at least 2 characters';
        }

        // Email validation
        if (!formData.email || formData.email.trim() === '') {
            newErrors.email = 'Email is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'Please enter a valid email address';
        }

        // Country Code validation
        if (!formData.countryCode || formData.countryCode.trim() === '') {
            newErrors.countryCode = 'Country code is required';
        } else if (!/^(\+)?\d{1,3}$/.test(formData.countryCode)) {
            newErrors.countryCode = 'Country code should be 1-3 digits (e.g., 1, 91, 44)';
        }

        // Phone validation
        if (!formData.phone || formData.phone.trim() === '') {
            newErrors.phone = 'Phone number is required';
        } else if (!/^\d{7,15}$/.test(formData.phone.replace(/[\s\-()]/g, ''))) {
            newErrors.phone = 'Phone number should be 7-15 digits';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validateForm()) {
            return;
        }

        try {
            // Organize data by service type
            const getServiceData = () => {
                switch(serviceType) {
                    case 'flight':
                        return {
                            flight_data: {
                                from: searchDetails.from,
                                to: searchDetails.to,
                                fromCity: searchDetails.fromCity,
                                toCity: searchDetails.toCity,
                                // Country → State → Airport of each side
                                ...Object.fromEntries(
                                    ['from', 'to'].flatMap((side) =>
                                        ['Country', 'CountryCode', 'State', 'StateCode', 'Airport', 'AirportCode', 'AirportCity']
                                            .map((k) => [`${side}${k}`, searchDetails[`${side}${k}`] ?? ''])),
                                ),
                                departureDate: searchDetails.departureDate,
                                returnDate: searchDetails.returnDate,
                                tripType: searchDetails.tripType,
                                adults: searchDetails.adults,
                                children: searchDetails.children,
                                infants: searchDetails.infants,
                                selectedClass: searchDetails.selectedClass,
                                isFlexibleDates: searchDetails.isFlexibleDates,
                                directOnly: !!searchDetails.directOnly,
                                // Multi city: every flight (airports with country / state, and date)
                                ...(searchDetails.tripType === 'multicity' && Array.isArray(searchDetails.legs) ? { legs: searchDetails.legs } : {}),
                            }
                        };
                    case 'hotel':
                        return {
                            hotel_data: {
                                hotelCountry: searchDetails.hotelCountry,
                                hotelCity: searchDetails.hotelCity,
                                stayType: searchDetails.stayType,
                                checkInDate: searchDetails.checkInDate,
                                checkOutDate: searchDetails.checkOutDate,
                                rooms: searchDetails.rooms,
                                adults: searchDetails.adults,
                                children: searchDetails.children,
                                infants: searchDetails.infants ?? 0,
                            }
                        };
                    case 'visa':
                        return {
                            visa_data: {
                                destinationCountry: searchDetails.destinationCountry,
                                passportCountry: searchDetails.passportCountry,
                                visaType: searchDetails.visaType,
                                numberOfTravelers: searchDetails.numberOfTravelers,
                                travelDate: searchDetails.travelDate,
                            },
                            visa_type_id: searchDetails.visaTypeId
                        };
                    case 'package':
                        return {
                            package_data: {
                                selectedCountry: searchDetails.selectedCountry,
                                selectedCity: searchDetails.selectedCity,
                                selectedAirport: searchDetails.selectedAirport,
                                checkInDate: searchDetails.checkInDate,
                                checkOutDate: searchDetails.checkOutDate,
                                nights: searchDetails.nights,
                                adults: searchDetails.adults,
                                children: searchDetails.children,
                                infants: searchDetails.infants ?? 0,
                                rooms: searchDetails.rooms,
                                flexibleDays: searchDetails.flexibleDays,
                            }
                        };
                    case 'airport-transfer':
                        return {
                            airport_transport_data: {
                                tripType: searchDetails.tripType,
                                pickupAirport: searchDetails.pickupAirport,
                                destinationLocation: searchDetails.destinationLocation,
                                pickupDate: searchDetails.pickupDate,
                                pickupTime: searchDetails.pickupTime,
                                returnPickupLocation: searchDetails.returnPickupLocation,
                                returnDestinationLocation: searchDetails.returnDestinationLocation,
                                returnDate: searchDetails.returnDate,
                                returnTime: searchDetails.returnTime,
                                passengers: searchDetails.passengers,
                            }
                        };
                    default:
                        return {};
                }
            };

            // Prepare complete booking data (normalize airport-transfer to transport for database)
            const bookingData = {
                type: serviceType === 'airport-transfer' ? 'transport' : serviceType,
                first_name: formData.firstName.trim(),
                email: formData.email.trim(),
                country_code: formData.countryCode.trim(),
                phone: formData.phone.trim(),
                status: 'pending',
                ...getServiceData(),
            };

            console.log('Submitting booking:', bookingData);

            const response = await fetch('/api/bookings', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify(bookingData),
            });

            if (response.ok) {
                setSubmitted(true);
                setTimeout(() => {
                    onClose();
                    setSubmitted(false);
                    setFormData({ firstName: '', email: '', countryCode: '1', phone: '' });
                    if (onSuccess) {
                        onSuccess();
                    }
                }, 3000);
            } else {
                alert('Error submitting booking');
            }
        } catch (error) {
            alert('Error submitting booking');
        }
    };

    // Blur page background when modal is open
    useEffect(() => {
        const appElement = document.getElementById('app');
        if (isOpen && appElement) {
            // Create a style element for the blur effect
            const style = document.createElement('style');
            style.id = 'modal-blur-style';
            style.innerHTML = `
                #app > * {
                    filter: blur(5px);
                    pointer-events: none;
                }
            `;
            document.head.appendChild(style);

            return () => {
                const styleEl = document.getElementById('modal-blur-style');
                if (styleEl) {
                    styleEl.remove();
                }
            };
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const title = serviceType === 'flight' ? 'Flight' : serviceType === 'hotel' ? 'Hotel' : serviceType === 'visa' ? 'Visa' : serviceType === 'package' ? 'Package' : 'Airport Transfer';

    const renderSearchDetails = () => {
        if (serviceType === 'flight') {
            return (
                <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '8px', marginBottom: '24px', border: '1px solid #e9ecef' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '12px', margin: '0 0 12px 0' }}>Flight Details</h3>
                    {/* Multi city: one line per flight */}
                    {searchDetails.tripType === 'multicity' && Array.isArray(searchDetails.legs) && (
                        <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
                            {searchDetails.legs.map((leg: any, i: number) => (
                                <div key={i} style={{ background: '#fff', border: '1px solid #e3e8ee', borderRadius: '8px', padding: '10px 14px', display: 'grid', gridTemplateColumns: '70px 1fr 24px 1fr 110px', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                    <span style={{ fontSize: '11px', color: '#0499ff', fontWeight: 800, textTransform: 'uppercase' }}>Flight {i + 1}</span>
                                    {(['from', 'to'] as const).map((side, k) => (
                                        <Fragment key={side}>
                                            {k === 1 && <i className="fa fa-long-arrow-right" style={{ color: '#999', textAlign: 'center' }}></i>}
                                            <span style={{ minWidth: 0 }}>
                                                <strong style={{ color: '#000' }}>{leg[`${side}AirportCode`]}</strong>{' '}
                                                <span style={{ color: '#333' }}>{leg[`${side}AirportCity`] || leg[`${side}Airport`]}</span>
                                                <span style={{ display: 'block', fontSize: '11px', color: '#888', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {[leg[`${side}Airport`], leg[`${side}Country`]].filter(Boolean).join(', ')}
                                                </span>
                                            </span>
                                        </Fragment>
                                    ))}
                                    <span style={{ textAlign: 'right', fontWeight: 600, color: '#000' }}>
                                        {leg.departureDate ? new Date(leg.departureDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                    {/* From / To: Country, State, Airport */}
                    {searchDetails.tripType !== 'multicity' && (searchDetails.fromAirportCode || searchDetails.toAirportCode) && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '14px' }}>
                            {(['from', 'to'] as const).map((side) => (
                                <div key={side} style={{ background: '#fff', border: '1px solid #e3e8ee', borderRadius: '8px', padding: '12px 14px' }}>
                                    <p style={{ fontSize: '11px', color: '#0499ff', margin: '0 0 8px 0', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        <i className={side === 'from' ? 'fa fa-plane-departure' : 'fa fa-plane-arrival'} style={{ marginRight: 6 }}></i>{side === 'from' ? 'From' : 'To'}
                                    </p>
                                    {[
                                        ['Country', searchDetails[`${side}Country`]],
                                        ['Airport', searchDetails[`${side}AirportCode`] ? `${searchDetails[`${side}Airport`]} (${searchDetails[`${side}AirportCode`]})` : ''],
                                    ].filter(([, v]) => v).map(([label, v]) => (
                                        <div key={label} style={{ display: 'flex', gap: '8px', fontSize: '13px', marginBottom: '4px' }}>
                                            <span style={{ color: '#666', minWidth: '58px', fontSize: '11px', fontWeight: 600, paddingTop: '1px' }}>{label}</span>
                                            <span style={{ color: '#000', fontWeight: 500 }}>{v}</span>
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                        {!searchDetails.fromAirportCode && searchDetails.from && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>From</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.from}</p>
                            </div>
                        )}
                        {!searchDetails.toAirportCode && searchDetails.to && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>To</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.to}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'multicity' && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Trip Type</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>Multi City ({searchDetails.legs?.length ?? 0} flights)</p>
                            </div>
                        )}
                        {searchDetails.tripType !== 'multicity' && searchDetails.departure && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Departure Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.departure).toLocaleDateString()}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'roundtrip' && searchDetails.return && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Return Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.return).toLocaleDateString()}</p>
                            </div>
                        )}
                        {searchDetails.adults && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Passengers</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>
                                    {searchDetails.adults} Adult{searchDetails.adults !== 1 ? 's' : ''}
                                    {(searchDetails.children ?? 0) > 0 && `, ${searchDetails.children} Child${searchDetails.children !== 1 ? 'ren' : ''}`}
                                    {(searchDetails.infants ?? 0) > 0 && `, ${searchDetails.infants} Infant${searchDetails.infants !== 1 ? 's' : ''}`}
                                </p>
                            </div>
                        )}
                        {searchDetails.class && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Class</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.class}</p>
                            </div>
                        )}
                        {searchDetails.isFlexibleDates && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Flexibility</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>±3 days</p>
                            </div>
                        )}
                        {searchDetails.directOnly && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Stops</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>Direct flights only</p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
        if (serviceType === 'hotel') {
            return (
                <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '8px', marginBottom: '24px', border: '1px solid #e9ecef' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '12px', margin: '0 0 12px 0' }}>Hotel Details</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                        {searchDetails.hotelCountry && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Country</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.hotelCountry}</p>
                            </div>
                        )}
                        {searchDetails.hotelCity && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>City</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.hotelCity}</p>
                            </div>
                        )}
                        {searchDetails.stayType && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Stay Type</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.stayType === 'overnight' ? 'Overnight Stay' : 'Day Use Stay'}</p>
                            </div>
                        )}
                        {searchDetails.checkInDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Check-in Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.checkInDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.checkOutDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Check-out Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.checkOutDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.rooms && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Rooms</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.rooms} Room{searchDetails.rooms !== 1 ? 's' : ''}</p>
                            </div>
                        )}
                        {searchDetails.adults && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Guests</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>
                                    {searchDetails.adults} Adult{searchDetails.adults !== 1 ? 's' : ''}
                                    {(searchDetails.children ?? 0) > 0 && `, ${searchDetails.children} Child${searchDetails.children !== 1 ? 'ren' : ''}`}
                                    {(searchDetails.infants ?? 0) > 0 && `, ${searchDetails.infants} Infant${searchDetails.infants !== 1 ? 's' : ''}`}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
        if (serviceType === 'package') {
            return (
                <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '8px', marginBottom: '24px', border: '1px solid #e9ecef' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '12px', margin: '0 0 12px 0' }}>Package Details</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                        {searchDetails.selectedCountry && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Country</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.selectedCountry}</p>
                            </div>
                        )}
                        {searchDetails.selectedCity && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>City</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.selectedCity}</p>
                            </div>
                        )}
                        {searchDetails.selectedAirport && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Airport</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.selectedAirport}</p>
                            </div>
                        )}
                        {searchDetails.checkInDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Check-in Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.checkInDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.checkOutDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Check-out Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.checkOutDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.nights && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Nights</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.nights} Night{searchDetails.nights !== 1 ? 's' : ''}</p>
                            </div>
                        )}
                        {searchDetails.rooms && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Rooms</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.rooms} Room{searchDetails.rooms !== 1 ? 's' : ''}</p>
                            </div>
                        )}
                        {searchDetails.adults && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Guests</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>
                                    {searchDetails.adults} Adult{searchDetails.adults !== 1 ? 's' : ''}
                                    {(searchDetails.children ?? 0) > 0 && `, ${searchDetails.children} Child${searchDetails.children !== 1 ? 'ren' : ''}`}
                                    {(searchDetails.infants ?? 0) > 0 && `, ${searchDetails.infants} Infant${searchDetails.infants !== 1 ? 's' : ''}`}
                                </p>
                            </div>
                        )}
                        {searchDetails.flexibleDays && searchDetails.flexibleDays > 0 && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Flexibility</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>±{searchDetails.flexibleDays} days</p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
        if (serviceType === 'airport-transfer') {
            return (
                <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '8px', marginBottom: '24px', border: '1px solid #e9ecef' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '12px', margin: '0 0 12px 0' }}>Transfer Details</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                        {searchDetails.tripType && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Trip Type</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.tripType === 'oneway' ? 'One Way' : 'Round Trip'}</p>
                            </div>
                        )}
                        {searchDetails.pickupAirport && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Pickup Airport</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.pickupAirport}</p>
                            </div>
                        )}
                        {searchDetails.destinationLocation && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Destination</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.destinationLocation}</p>
                            </div>
                        )}
                        {searchDetails.pickupDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Pickup Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.pickupDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.pickupTime && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Pickup Time</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.pickupTime}</p>
                            </div>
                        )}
                        {searchDetails.passengers && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Passengers</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.passengers} Passenger{searchDetails.passengers !== 1 ? 's' : ''}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'return' && searchDetails.returnDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Return Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.returnDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'return' && searchDetails.returnTime && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Return Time</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.returnTime}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'return' && searchDetails.returnPickupLocation && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Return Pickup</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.returnPickupLocation}</p>
                            </div>
                        )}
                        {searchDetails.tripType === 'return' && searchDetails.returnDestinationLocation && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Return Drop-off</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.returnDestinationLocation}</p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
        if (serviceType === 'visa') {
            return (
                <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '8px', marginBottom: '24px', border: '1px solid #e9ecef' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#000000', marginBottom: '12px', margin: '0 0 12px 0' }}>Booking Details</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                        {searchDetails.destinationCountry && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Destination Country</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.destinationCountry}</p>
                            </div>
                        )}
                        {searchDetails.passportCountry && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Passport Country</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.passportCountry}</p>
                            </div>
                        )}
                        {searchDetails.visaType && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Visa Type</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.visaType}</p>
                            </div>
                        )}
                        {searchDetails.numberOfTravelers && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Number of Travelers</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{searchDetails.numberOfTravelers}</p>
                            </div>
                        )}
                        {searchDetails.travelDate && (
                            <div>
                                <p style={{ fontSize: '11px', color: '#666', margin: '0 0 4px 0', fontWeight: 600 }}>Travel Date</p>
                                <p style={{ fontSize: '13px', color: '#000000', margin: 0, fontWeight: 500 }}>{new Date(searchDetails.travelDate).toLocaleDateString()}</p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
        return null;
    };

    const modalContent = (
        <>
            {/* Dark Overlay */}
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.6)', zIndex: 9999, animation: 'fadeIn 0.3s ease' }} />

            {/* Modal */}
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
                {submitted ? (
                    // Thank You Popup
                    <div style={{ background: '#fff', borderRadius: '16px', padding: '40px', maxWidth: '500px', width: '90%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)', animation: 'slideUp 0.3s ease' }}>
                        <div style={{ fontSize: '48px', marginBottom: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                            <i className={`fa fa-${serviceType === 'flight' ? 'plane' : serviceType === 'hotel' ? 'building' : serviceType === 'visa' ? 'passport' : serviceType === 'package' ? 'cube' : 'car'}`} style={{ color: '#0499ff', fontSize: '48px' }}></i>
                        </div>
                        <h2 style={{ fontSize: '24px', fontWeight: 700, color: '#0499ff', marginBottom: '12px' }}>Thank You!</h2>
                        <p style={{ fontSize: '16px', color: '#666', marginBottom: '8px', lineHeight: '1.6' }}>
                            Thank you for booking with us. We're fetching the best {title.toLowerCase()} offers for you!
                        </p>
                        <p style={{ fontSize: '14px', color: '#999', marginBottom: '24px' }}>
                            Our team will contact you within 24 hours with {title.toLowerCase()} options.
                        </p>

                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', alignItems: 'center', marginBottom: '20px' }}>
                            <p style={{ fontSize: '14px', color: '#333', margin: 0 }}>Need more info?</p>
                            <a href="https://wa.me/message/W5DBNURIYOKOF1" target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', background: '#25D366', color: '#fff', borderRadius: '50%', fontSize: '20px', textDecoration: 'none', transition: 'transform 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'} onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                                <i className="fa fa-whatsapp"></i>
                            </a>
                        </div>
                    </div>
                ) : (
                    // Booking Form Popup
                    <div style={{ background: '#fff', borderRadius: '16px', padding: '40px', minWidth: '700px', maxWidth: '85vw', maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)', animation: 'slideUp 0.3s ease' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#000000', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <i className={`fa fa-${serviceType === 'flight' ? 'plane' : serviceType === 'hotel' ? 'building' : serviceType === 'visa' ? 'passport' : serviceType === 'package' ? 'cube' : 'car'}`} style={{ color: '#000000', fontSize: '20px' }}></i>
                                Complete Your {title} Booking
                            </h2>
                            <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
                        </div>

                        {/* Search Details Section */}
                        {renderSearchDetails()}

                        {/* Form Fields */}
                        <div style={{ display: 'grid', gap: '14px', marginBottom: '24px' }}>
                            {/* Row 1: First Name and Email (One Row, Two Columns) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                                {/* First Name */}
                                <div>
                                    <label style={{ display: 'block', fontSize: '11px', color: '#666', marginBottom: '6px', fontWeight: 600 }}>First Name</label>
                                    <input type="text" name="firstName" placeholder="First name" value={formData.firstName} onChange={handleInputChange} style={{ width: '100%', padding: '10px', border: `1.5px solid ${errors.firstName ? '#dc3545' : '#ddd'}`, borderRadius: '6px', fontSize: '12px', boxSizing: 'border-box', transition: 'border-color 0.3s' }} onFocus={(e) => e.currentTarget.style.borderColor = errors.firstName ? '#dc3545' : '#0066cc'} onBlur={(e) => e.currentTarget.style.borderColor = errors.firstName ? '#dc3545' : '#ddd'} />
                                    {errors.firstName && <p style={{ fontSize: '11px', color: '#dc3545', margin: '4px 0 0 0' }}>{errors.firstName}</p>}
                                </div>

                                {/* Email */}
                                <div>
                                    <label style={{ display: 'block', fontSize: '11px', color: '#666', marginBottom: '6px', fontWeight: 600 }}>Email</label>
                                    <input type="email" name="email" placeholder="Email" value={formData.email} onChange={handleInputChange} style={{ width: '100%', padding: '10px', border: `1.5px solid ${errors.email ? '#dc3545' : '#ddd'}`, borderRadius: '6px', fontSize: '12px', boxSizing: 'border-box', transition: 'border-color 0.3s' }} onFocus={(e) => e.currentTarget.style.borderColor = errors.email ? '#dc3545' : '#0066cc'} onBlur={(e) => e.currentTarget.style.borderColor = errors.email ? '#dc3545' : '#ddd'} />
                                    {errors.email && <p style={{ fontSize: '11px', color: '#dc3545', margin: '4px 0 0 0' }}>{errors.email}</p>}
                                </div>
                            </div>

                            {/* Row 2: Country Code and Phone (One Row, Two Columns) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '14px' }}>
                                {/* Country Code - Fillable Text Input */}
                                <div>
                                    <label style={{ display: 'block', fontSize: '11px', color: '#666', marginBottom: '6px', fontWeight: 600 }}>Code</label>
                                    <input type="text" name="countryCode" placeholder="1" value={formData.countryCode} onChange={handleInputChange} style={{ width: '100%', padding: '10px', border: `1.5px solid ${errors.countryCode ? '#dc3545' : '#ddd'}`, borderRadius: '6px', fontSize: '12px', boxSizing: 'border-box', transition: 'border-color 0.3s' }} onFocus={(e) => e.currentTarget.style.borderColor = errors.countryCode ? '#dc3545' : '#0066cc'} onBlur={(e) => e.currentTarget.style.borderColor = errors.countryCode ? '#dc3545' : '#ddd'} />
                                    {errors.countryCode && <p style={{ fontSize: '10px', color: '#dc3545', margin: '3px 0 0 0' }}>{errors.countryCode}</p>}
                                </div>

                                {/* Phone */}
                                <div>
                                    <label style={{ display: 'block', fontSize: '11px', color: '#666', marginBottom: '6px', fontWeight: 600 }}>Phone Number</label>
                                    <input type="tel" name="phone" placeholder="Phone Number" value={formData.phone} onChange={handleInputChange} style={{ width: '100%', padding: '10px', border: `1.5px solid ${errors.phone ? '#dc3545' : '#ddd'}`, borderRadius: '6px', fontSize: '12px', boxSizing: 'border-box', transition: 'border-color 0.3s' }} onFocus={(e) => e.currentTarget.style.borderColor = errors.phone ? '#dc3545' : '#0066cc'} onBlur={(e) => e.currentTarget.style.borderColor = errors.phone ? '#dc3545' : '#ddd'} />
                                    {errors.phone && <p style={{ fontSize: '11px', color: '#dc3545', margin: '4px 0 0 0' }}>{errors.phone}</p>}
                                </div>
                            </div>
                        </div>

                        {/* Buttons */}
                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                            <button onClick={onClose} style={{ padding: '10px 20px', border: '1.5px solid #ddd', background: '#fff', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', color: '#666', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#999'; e.currentTarget.style.background = '#f9f9f9'; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#ddd'; e.currentTarget.style.background = '#fff'; }}>
                                Cancel
                            </button>
                            <button onClick={handleSubmit} style={{ padding: '10px 30px', background: '#0499ff', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 8px 16px rgba(4, 153, 255, 0.3)'; e.currentTarget.style.transform = 'translateY(-2px)'; }} onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'translateY(0)'; }}>
                                Submit Booking
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <style>{`
                @keyframes slideUp {
                    from {
                        opacity: 0;
                        transform: translateY(20px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
                @keyframes fadeIn {
                    from {
                        opacity: 0;
                    }
                    to {
                        opacity: 1;
                    }
                }
            `}
            </style>
        </>
    );

    return createPortal(modalContent, document.body);
}

