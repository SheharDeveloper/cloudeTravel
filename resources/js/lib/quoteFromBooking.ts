/**
 * Bookings → Create Quotation: the travel quote form's starting values, taken
 * from the customer's enquiry (dates, travellers, hotel city, flight route,
 * visa country, transfer). Everything stays editable in the form.
 */
export interface QuotePrefill {
    /** The booking's service: hotel, flight, visa, package or transport */
    service: string;
    form: Record<string, any>;
    hotels: any[];
    flights: any[];
    tripType: 'one_way' | 'round_trip';
    visas: any[];
    transports: any[];
}

const day = (d: any): string => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '');

const addDays = (d: string, n: number): string => {
    const date = new Date(`${d}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + n);
    return date.toISOString().slice(0, 10);
};

const nightsBetween = (a: string, b: string): number =>
    a && b ? Math.max(1, Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)) : 1;

const place = (...parts: any[]) => parts.filter((p) => typeof p === 'string' && p.trim()).join(', ');

const id = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** "Heathrow (LHR), United Kingdom" for a flight side */
const airport = (d: any, side: 'from' | 'to') => {
    if (!d) return '';
    const name = d[`${side}Airport`] || d[side] || d[`${side}City`] || '';
    const code = d[`${side}AirportCode`];
    return place(code && name && !String(name).includes(code) ? `${name} (${code})` : name, d[`${side}Country`]);
};

export function quoteFromBooking(b: any): QuotePrefill {
    const type: string = b?.type || b?.service || '';
    const flight = b?.flight_data || {};
    const hotel = b?.hotel_data || {};
    const visa = b?.visa_data || {};
    const pkg = b?.package_data || {};
    const transfer = b?.airport_transport_data || {};
    const name = b?.first_name || b?.name || 'Customer';

    // Dates of the trip, by service
    let start = '';
    let end = '';
    if (type === 'hotel') { start = day(hotel.checkInDate); end = day(hotel.checkOutDate); }
    else if (type === 'package') { start = day(pkg.checkInDate); end = day(pkg.checkOutDate); }
    else if (type === 'flight') { start = day(flight.departureDate || flight.legs?.[0]?.departureDate); end = day(flight.returnDate || flight.legs?.[flight.legs?.length - 1]?.departureDate); }
    else if (type === 'visa') { start = day(visa.travelDate); }
    else if (type === 'transport') { start = day(transfer.pickupDate); end = day(transfer.returnDate); }
    if (start && (!end || end <= start)) end = addDays(start, Math.max(1, Number(pkg.nights) || 1));

    const src = type === 'hotel' ? hotel : type === 'package' ? pkg : type === 'flight' ? flight : {};
    const adults = Number(src.adults ?? (type === 'visa' ? visa.numberOfTravelers : transfer.passengers)) || 1;

    // Title: "Hotel in Dubai for Ravi", "Flight LHR → DEL for Ravi" …
    const where =
        type === 'hotel' ? place(hotel.hotelCity, hotel.hotelCountry)
        : type === 'package' ? place(pkg.selectedCity, pkg.selectedCountry)
        : type === 'flight' ? [flight.fromAirportCode || flight.legs?.[0]?.fromAirportCode, flight.toAirportCode || flight.legs?.[flight.legs?.length - 1]?.toAirportCode].filter(Boolean).join(' → ')
        : type === 'visa' ? visa.destinationCountry || ''
        : type === 'transport' ? transfer.pickupAirport || ''
        : '';
    const label = type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Trip';
    const display_name = `${label}${where ? (type === 'flight' ? ` ${where}` : ` in ${where}`) : ''} for ${name}`;

    const hotels: any[] = [];
    if (type === 'hotel' || type === 'package') {
        const d = type === 'hotel' ? hotel : pkg;
        hotels.push({
            id: id(), name: '', displayName: '', stars: '', price: '', description: '',
            location: type === 'hotel' ? place(hotel.hotelCity, hotel.hotelCountry) : place(pkg.selectedCity, pkg.selectedCountry),
            address: '', startDate: start, rooms: d.rooms ? String(d.rooms) : '',
        });
    }

    const flights: any[] = [];
    let tripType: 'one_way' | 'round_trip' = 'one_way';
    const blankFlight = { airline: '', flightNumber: '', departure: '', arrival: '', duration: '', cabin: flight.selectedClass || flight.class || '', price: '', visaType: '', country: '' };
    if (type === 'flight') {
        if (Array.isArray(flight.legs) && flight.legs.length) {
            flight.legs.forEach((leg: any) => flights.push({ ...blankFlight, id: id(), route: `${airport(leg, 'from')} → ${airport(leg, 'to')}`, journeyType: 'outbound', date: day(leg.departureDate) }));
        } else {
            const route = `${airport(flight, 'from')} → ${airport(flight, 'to')}`;
            if (flight.tripType === 'roundtrip') {
                tripType = 'round_trip';
                const pairId = `pair-0-${Date.now()}`;
                flights.push({ ...blankFlight, id: id(), route, journeyType: 'outbound', date: day(flight.departureDate), pairId });
                flights.push({ ...blankFlight, id: id(), route: `${airport(flight, 'to')} → ${airport(flight, 'from')}`, journeyType: 'inbound', date: day(flight.returnDate), pairId });
            } else {
                flights.push({ ...blankFlight, id: id(), route, journeyType: 'outbound', date: day(flight.departureDate) });
            }
        }
    } else if (type === 'package' && pkg.selectedAirport) {
        flights.push({ ...blankFlight, id: id(), route: `${pkg.selectedAirport} → ${place(pkg.selectedCity, pkg.selectedCountry)}`, journeyType: 'outbound', date: start });
    }

    const visas: any[] = type === 'visa'
        ? [{ id: id(), country: visa.destinationCountry || '', type: visa.visaType || '', duration: '', processingTime: '', cost: '', notes: '' }]
        : [];

    const transports: any[] = type === 'transport'
        ? [{ id: id(), vehicleType: '', pickup: transfer.pickupAirport || '', dropoff: transfer.destinationLocation || '', driver: '', price: '' }]
        : [];

    return {
        service: type,
        form: {
            display_name,
            check_in_date: start,
            checkout_date: end,
            night: start && end ? String(nightsBetween(start, end)) : '',
            adults,
            children: Number(src.children) || 0,
            infants: Number(src.infants) || 0,
        },
        hotels,
        flights,
        tripType,
        visas,
        transports,
    };
}
