<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Invoice View</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@4.6.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/css/all.min.css">
    <style>
        /* @media print {
            .no-print { display: none; }
            body { margin: 0; padding: 0; }
            .container { width: 100%; max-width: 100%; }
        } */
            @media print {

    .page-break-before {
        page-break-before: always !important;
    }
    /* Hide everything by default */
    body * {
        visibility: hidden !important;
    }

    /* Show only the print area and its children */
    #print-area, #print-area * {
        visibility: visible !important;
    }

    #print-area {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        margin: 0;
        padding: 15px;
    }

    /* Hide specific elements */
    .no-print, .phpdebugbar, .debugbar {
        display: none !important;
    }

    /* Clean print layout */
    body {
        margin: 0;
        padding: 0;
        background: white !important;
    }

    .container {
        width: 100%;
        max-width: 100%;
        margin: 0;
        padding: 15px;
    }
}


        .outer-div {
            background-color: #fff;
            width: 100%;
        }

        .outer-div-inner {
            margin: 2% auto;
            padding: 20px 25px;
            box-shadow: 0px 0px 10px rgba(0,0,0,0.07);
        }

        .header-section {
            border-bottom: 2px solid #797777;
            padding-bottom: 10px;
            margin-bottom: 10px;
        }

        .invoice-title {
            text-align: center;
            font-size: 35px;
            font-weight: 800;
            text-transform: uppercase;
        }

        .invoice-info {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin: 10px 0;
        }

        .invoice-info-box {
            flex: 1;
        }

        .invoice-info-right {
            display:flex;
           justify-content:end;
            flex: 1;
        }

        .to-from-section {
            display: flex;
            gap: 40px;
            margin: 30px 0;
        }

        .to-section, .from-section {
            flex: 1;
        }



        .to-section h3, .from-section h3 {
            font-size: 24px;
            font-weight: 600;
            color: #26ace2;
            margin-bottom: 10px;
        }

        .section-header {
            width:max-content;
            background-color: #26ace2;
            color: white;
            padding: 5px 20px;
            font-size: 18px;
            font-weight: 600;
            margin-top: 15px;
            margin-bottom: 15px;
        }

        .table {
            margin-top: 15px;
            border-collapse: collapse;
            width: 100%;
        }

        .table th {
            background-color: #d0dfea;
            color: #000;
            font-weight: 600;
            padding: 10px;
            border: 1px solid #dee2e6;
            text-transform: uppercase;
        }

        .table td {
            padding: 1px 10px;
            border: 1px solid #dee2e6;
        }

            table.paymenttable {
                width: 50%;
            }

        .text-light-blue {
            color: #26ace2;
            font-weight: 600;
        }

        .summary-section {
            margin-top: 40px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
        }

        .summary-item {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #eee;
        }

        .summary-item.total-row {
            font-weight: 600;
            font-size: 16px;
            border-bottom: 2px solid #333;
            border-top: 2px solid #333;
            padding: 12px 0;
            margin-top: 10px;
        }

        .terms-section {
            margin-top: 5px;
            padding: 10px;
            background-color: #f8f9fa;

        }

        .terms-section h4 {
            font-weight: 600;
            margin-bottom: 15px;
        }

        .terms-section ul {
            margin-left: 20px;
        }

        .terms-section li {
            margin-bottom: 10px;
            text-align: justify;
            line-height: 1.6;
        }

        .signature-section {
            margin-top: 10px;
            text-align: right;
        }

        .signature-line {
            display: inline-block;
            border-top: 2px solid #333;
            padding-top: 10px;
            margin-top: 60px;
        }

        .button-section {
            text-align: center;
            margin-top: 30px;
            gap: 10px;
        }

        .float-right {
            float: right;
        }

        .responsive-center {
            text-align: center;
        }

        h1, h2, h3, h4 {
            margin-top: 0;
        }

        .print-button {
            background-color: #28a745;
            color: white;
            padding: 10px 20px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        }

        .print-button:hover {
            background-color: #218838;
        }
    </style>
</head>
<body>
@php
    // Values from this booking (see DocumentSignService::invoiceData)
    $currency = $booking->currency_symbol;
    $origin = $details['origin'] ?? 'N/A';
    $destination = $details['destination'] ?? 'N/A';
    $visaName = $details['visa_name'] ?? 'N/A';
    $visaType = $details['visa_type'] ?? 'N/A';

    // One applicant's share of each charge
    $visaFee = (float) ($details['embassy_fee'] ?? $perPerson['base']);
    $serviceCharge = (float) ($details['service_fee'] ?? $perPerson['service']);
    $vatCharge = (float) ($details['tax_fee'] ?? $perPerson['tax']);
    $showVat = $booking->tax_amount > 0;

    $price = (float) $booking->total_amount;
    // The payments recorded with "Pay" (Invoices): one row per method; none yet → cash on the booking date as before
    $paymentRows = [];
    if (! empty($details['payment']['paid_on'])) {
        $paymentRows[] = [$details['payment']['mode'], (float) ($details['payment']['amount'] ?? 0), $details['payment']['paid_on'], null];
    }
    // Discounts given when paying: they lower the balance, but aren't money received
    $paymentDiscounts = [];
    foreach ($details['payments'] ?? [] as $p) {
        if (! empty($p['cards'])) {
            // Each card on its own line (last 4 digits), then cash / bank transfer
            foreach ($p['cards'] as $card) {
                $paymentRows[] = [$card['type'], (float) $card['amount'], $p['paid_on'], $card['last4'] ?? null];
            }
            foreach ($p['methods'] ?? [] as $mode => $amount) {
                if (! in_array($mode, ['credit_card', 'debit_card'], true)) {
                    $paymentRows[] = [$mode, (float) $amount, $p['paid_on'], null];
                }
            }
        } else {
            foreach ($p['methods'] ?? [] as $mode => $amount) {
                $paymentRows[] = [$mode, (float) $amount, $p['paid_on'], in_array($mode, ['credit_card', 'debit_card'], true) ? ($p['card_last4'] ?? null) : null];
            }
        }
        if ((float) ($p['discount'] ?? 0) > 0) {
            $paymentDiscounts[] = [(float) $p['discount'], $p['discount_note'] ?? null, $p['paid_on']];
        }
    }
    // What's been paid so far, and what's still owed (part payments with "Pay")
    $amountPaid = round(array_sum(array_column($paymentRows, 1)), 2);
    $discountGiven = round(array_sum(array_column($paymentDiscounts, 0)), 2);
    $balanceDue = round(max($price - $amountPaid - $discountGiven, 0), 2);
    $paymentStatus = $amountPaid + $discountGiven <= 0 ? 'UNPAID' : ($balanceDue <= 0.005 ? 'PAID' : 'PARTIALLY PAID');
    $statusColor = ['PAID' => '#198754', 'PARTIALLY PAID' => '#e6a700', 'UNPAID' => '#dc3545'][$paymentStatus];
    $terms = config('document_sign.terms');
@endphp


<div id="print-area">
<div class="outer-div" id="ViewApplicationDiv">
    <div class="outer-div-inner container">

        <div style="text-align: left; border-bottom:1px solid black; padding-bottom:10px">
            <img src="{{ $brand['logo'] ?: asset('assets/images/logo.png') }}"
                alt="{{ $brand['name'] }}"
                style="height: 150px; max-width: 460px; width: auto; object-fit: contain;">
        </div>


    <div class="invoice-info">
        <div class="invoice-info-box"></div>
        <div class="invoice-info-box">
                  {{-- A B2B invoice (superadmin → agency) is a trade invoice --}}
                  <div class="invoice-title">{{ ! empty($booking->details['b2b']) ? 'TRADE INVOICE' : 'INVOICE' }}</div>

        </div>
        <div class="invoice-info-right">
            <table style=" border: none;">
                <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap;line-height:19px">Invoice Date</td>
                    <td style="border: none; font-weight: bold;  white-space:nowrap; padding:0px 6px;line-height:19px"><span style="font-weight:bold">:</span></td>
                    {{-- Create Invoice: the date chosen on the form; otherwise the day it was made --}}
                    <td style="border: none; width:60px; white-space:nowrap;line-height:19px">{{ ($booking->service === 'manual' && $booking->service_date ? \Illuminate\Support\Carbon::parse($booking->service_date) : $booking->created_at)->format('d F Y') }}</td>
                </tr>
                <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap;line-height:19px">Invoice No</td>
                    <td style="border: none; font-weight: bold; white-space:nowrap; padding:0px 6px;line-height:19px"><span style="font-weight:bold">:</span></td>
                    <td style="border: none; width:60px; white-space:nowrap;line-height:19px">{{ $booking->invoice_number }}</td>
                </tr>
                @if(!empty($clientId))
                <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap;line-height:19px">Client ID</td>
                    <td style="border: none; font-weight: bold; white-space:nowrap; padding:0px 6px;line-height:19px"><span style="font-weight:bold">:</span></td>
                    <td style="border: none; width:60px; white-space:nowrap;line-height:19px">{{ $clientId }}</td>
                </tr>
                @endif
            </table>
        </div>
    </div>

    <div class="to-from-section" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 40px; margin: 20px 0;">
    <!-- TO SECTION (Left) -->
    <div class="to-section" style="flex: 1; text-align: left;">
        <h3 style="font-size: 24px; font-weight: 600; color: #26ace2; margin-bottom: 10px;">To</h3>

        <p style="margin: 0; line-height:19px">
            {{ strtoupper($to['name']) }}<br>
            @foreach($to['lines'] as $line)
                {{ strtoupper($line) }}<br>
            @endforeach
        </p>
    </div>
    <div style="width:26%">

    </div>

    <!-- FROM SECTION (Right) -->
    <div class="from-section" style="flex: 1; ">

        <div class="invoice-info-right">
        <table style=" border: none;">
             <tr>
                    <td style="border: none; width:60px; white-space:nowrap" colspan="3"><h3 style="font-size: 24px; font-weight: 600; color: #26ace2; margin-bottom: 10px;">Issued By</h3></td>
                </tr>
                @foreach($issuedBy['lines'] as $i => $line)
                <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap">{{ $i === 0 ? 'ADDRESS' : '' }}</td>
                    <td style="border: none; font-weight: bold;  white-space:nowrap; padding:0px 6px">@if($i === 0)<span style="font-weight:bold">:</span>@endif</td>
                    <td style="border: none; width:60px; white-space:nowrap; line-height:17px">{{ strtoupper($line) }}</td>
                </tr>
                @endforeach
                 <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap;line-height:19px">TEL</td>
                    <td style="border: none; font-weight: bold;  white-space:nowrap; padding:0px 6px; line-height:19px"><span style="font-weight:bold">:</span></td>
                    <td style="border: none; width:60px; white-space:nowrap; line-height:19px">{{ $issuedBy['phone'] }}</td>
                </tr>
                 <tr>
                    <td style="border: none; font-weight: bold; width:60px; white-space:nowrap;line-height:19px">E-MAIL</td>
                    <td style="border: none; font-weight: bold;  white-space:nowrap; padding:0px 6px; line-height:19px"><span style="font-weight:bold">:</span></td>
                    <td style="border: none; width:60px; white-space:nowrap; line-height:19px">{{ $issuedBy['email'] }}</td>
                </tr>
            </table>
                </div>

        </div>
</div>


    @if($booking->service === 'package')
    @php
        // An accepted travel quote (see QuoteInvoiceService): its items, then the price lines
        $manual = ($details['manual_price'] ?? null) !== null;
        $perPersonPricing = !empty($details['per_person_pricing']);
        $amountHead = $perPersonPricing ? 'AMOUNT (PER PERSON)' : 'AMOUNT';
        $itemAmount = fn ($value) => (!$manual && is_numeric($value) && (float) $value > 0)
            ? $currency . number_format((float) $value, 2)
            : 'INCLUDED';
        $hotels = $details['hotels'] ?? [];
        $flights = $details['flights'] ?? [];
        $visas = $details['visas'] ?? [];
        $transports = $details['transports'] ?? [];
        $stay = trim(
            (!empty($details['check_in_date']) ? \Carbon\Carbon::parse($details['check_in_date'])->format('d M Y') : '') . ' - ' .
            (!empty($details['checkout_date']) ? \Carbon\Carbon::parse($details['checkout_date'])->format('d M Y') : ''),
            ' -'
        );
        // Made from a booking without a hotel: its one date, not check-in, check-out and nights
        $serviceDate = count($hotels) ? null : ([
            'flight' => 'FLIGHT BOOKING DATE',
            'visa' => 'DATE OF ARRIVAL',
            'transport' => 'PICKUP DATE',
        ][$details['booking_type'] ?? ''] ?? null);
        if ($serviceDate) {
            $stay = !empty($details['check_in_date']) ? \Carbon\Carbon::parse($details['check_in_date'])->format('d M Y') : '';
        }
        $travellerParts = array_filter([
            ($details['adults'] ?? 0) ? $details['adults'] . ' ADULT' . ($details['adults'] > 1 ? 'S' : '') : null,
            ($details['children'] ?? 0) ? $details['children'] . ' CHILD' . ($details['children'] > 1 ? 'REN' : '') : null,
            ($details['infants'] ?? 0) ? $details['infants'] . ' INFANT' . ($details['infants'] > 1 ? 'S' : '') : null,
        ]);
        $discount = (float) ($details['discount'] ?? 0);
        $taxPercent = (float) ($details['tax_percent'] ?? 0);
    @endphp

    <div class="section-header">TRAVEL PACKAGE</div>
    <table class="table">
        <tbody>
            <tr>
                <td style="padding:6px 10px"><strong>PACKAGE</strong></td>
                <td style="padding:6px 10px">{{ strtoupper($details['title'] ?? 'Travel Package') }}</td>
                <td style="padding:6px 10px"><strong>{{ $serviceDate ?? 'TRAVEL DATES' }}</strong></td>
                <td style="padding:6px 10px">{{ strtoupper($stay ?: 'N/A') }}@if(!$serviceDate && !empty($details['nights'])) ({{ $details['nights'] }} NIGHTS)@endif</td>
            </tr>
            <tr>
                <td style="padding:6px 10px"><strong>TRAVELLERS</strong></td>
                <td style="padding:6px 10px">{{ $travellerParts ? implode(', ', $travellerParts) : $booking->passengers }}</td>
                <td style="padding:6px 10px"><strong>LEAD NAME</strong></td>
                <td style="padding:6px 10px">{{ strtoupper($to['name']) }}</td>
            </tr>
        </tbody>
    </table>

    @if(count($hotels))
    <div class="section-header">HOTELS</div>
    <table class="table">
        <thead>
            <tr><th>HOTEL</th><th>LOCATION</th><th>ROOMS</th><th>BOARD</th><th>{{ $amountHead }}</th></tr>
        </thead>
        <tbody>
            @foreach($hotels as $hotel)
                <tr>
                    <td>{{ strtoupper(($hotel['name'] ?? '') ?: ($hotel['displayName'] ?? '')) }}@if(!empty($hotel['stars']))<br><small>{{ $hotel['stars'] }} STAR</small>@endif</td>
                    <td>{{ strtoupper(implode(', ', array_filter([$hotel['location'] ?? null, $hotel['address'] ?? null]))) }}</td>
                    <td>{{ $hotel['rooms'] ?? '-' }}</td>
                    <td>{{ strtoupper($details['board'] ?? '-') ?: '-' }}</td>
                    <td>{{ $itemAmount($hotel['price'] ?? null) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @endif

    @if(count($flights))
    <div class="section-header">FLIGHTS</div>
    <table class="table">
        <thead>
            <tr><th>AIRLINE</th><th>FLIGHT NO</th><th>ROUTE</th><th>DEPARTURE / ARRIVAL</th><th>JOURNEY</th><th>{{ $amountHead }}</th></tr>
        </thead>
        <tbody>
            @foreach($flights as $flight)
                <tr>
                    <td>{{ strtoupper($flight['airline'] ?? '') }}</td>
                    <td>{{ strtoupper($flight['flightNumber'] ?? '') }}</td>
                    <td>{{ strtoupper($flight['route'] ?? '') }}</td>
                    <td>@if(!empty($flight['date'])){{ strtoupper(\Carbon\Carbon::parse($flight['date'])->format('d M Y')) }}<br>@endif{{ $flight['departure'] ?? '-' }} / {{ $flight['arrival'] ?? '-' }}</td>
                    <td>{{ ($flight['journeyType'] ?? '') === 'inbound' ? 'RETURN' : 'OUTBOUND' }}</td>
                    <td>{{ $itemAmount($flight['price'] ?? null) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @endif

    @if(count($visas))
    <div class="section-header">VISA SERVICES</div>
    <table class="table">
        <thead>
            <tr><th>COUNTRY</th><th>VISA TYPE</th><th>DURATION</th><th>{{ $amountHead }}</th></tr>
        </thead>
        <tbody>
            @foreach($visas as $visa)
                <tr>
                    <td>{{ strtoupper($visa['country'] ?? '') }}</td>
                    <td>{{ strtoupper($visa['type'] ?? '') }}</td>
                    <td>{{ strtoupper($visa['duration'] ?? '') }}</td>
                    <td>{{ $itemAmount($visa['cost'] ?? null) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @endif

    @if(count($transports))
    <div class="section-header">TRANSPORT</div>
    <table class="table">
        <thead>
            <tr><th>VEHICLE</th><th>PICKUP</th><th>DROP-OFF</th><th>{{ $amountHead }}</th></tr>
        </thead>
        <tbody>
            @foreach($transports as $transport)
                <tr>
                    <td>{{ strtoupper($transport['vehicleType'] ?? '') }}</td>
                    <td>{{ strtoupper($transport['pickup'] ?? '') }}</td>
                    <td>{{ strtoupper($transport['dropoff'] ?? '') }}</td>
                    <td>{{ $itemAmount($transport['price'] ?? null) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @endif

    {{-- Price lines: the package price, then discount and tax --}}
    <table class="paymenttable table" style="margin-left:auto">
        <tbody>
            @if($perPersonPricing)
                <tr>
                    <td style="padding:6px 10px"><strong>PRICE PER PERSON</strong></td>
                    <td style="padding:6px 10px; text-align:right">{{ $currency }}{{ number_format((float) ($details['price_per_person'] ?? 0), 2) }} × {{ $booking->passengers }}</td>
                </tr>
            @endif
            <tr>
                <td style="padding:6px 10px"><strong>PACKAGE PRICE</strong></td>
                <td style="padding:6px 10px; text-align:right">{{ $currency }}{{ number_format((float) $booking->base_amount, 2) }}</td>
            </tr>
            @if($discount > 0)
                <tr>
                    <td style="padding:6px 10px"><strong>DISCOUNT</strong></td>
                    <td style="padding:6px 10px; text-align:right">- {{ $currency }}{{ number_format($discount, 2) }}</td>
                </tr>
            @endif
            @if($booking->tax_amount > 0)
                <tr>
                    <td style="padding:6px 10px"><strong>TAX{{ $taxPercent > 0 ? ' (' . rtrim(rtrim(number_format($taxPercent, 2), '0'), '.') . '%)' : '' }}</strong></td>
                    <td style="padding:6px 10px; text-align:right">{{ $currency }}{{ number_format((float) $booking->tax_amount, 2) }}</td>
                </tr>
            @endif
        </tbody>
    </table>
    @elseif($booking->service === 'visa')
    <div class="section-header">VISA SERVICES</div>

    <table class="table">
        <thead>
            <tr>
                <th>APPLICANT NAME</th>
                <th>COUNTRY</th>
                <th>VISA TYPE</th>
                <th>VISA FEES</th>
                <th>SERVICE CHARGE</th>
                @if($showVat)
                  <th>VAT CHARGE</th>
                @endif
                <th>AMOUNT</th>
            </tr>
        </thead>
        <tbody>
            {{-- One row per applicant on the booking (a B2B invoice: the applicants of the agency's booking it bills) --}}
            @php
                $visaRows = $booking->applications->isNotEmpty()
                    ? $booking->applications->map(fn ($a) => (object) ['name' => trim($a->first_name . ' ' . $a->last_name), 'amount' => (float) $a->amount])
                    : collect($booking->details['b2b']['applicants'] ?? [])->map(fn ($n) => (object) [
                        'name' => $n,
                        'amount' => round((float) $booking->total_amount / max(1, (int) $booking->passengers), 2),
                    ]);
            @endphp
            @foreach($visaRows as $application)
                <tr>
                    <td>{{ strtoupper($application->name) }}</td>
                    <td>{{ strtoupper($origin) }} <br>
                        To <br>
                        {{ strtoupper($destination) }}
                    </td>
                    <td>
                    {{ strtoupper($visaName) }}<br>

                    {{ strtoupper($visaType) }}
                    </td>
                    <td>{{ $currency }}{{ number_format($visaFee, 2) }}</td>
                    <td>{{ $currency }}{{ number_format($serviceCharge, 2) }}</td>
                    @if($showVat)
                        <td>{{ $currency }}{{ number_format($vatCharge, 2) }}</td>
                    @endif
                    <td>{{ $currency }}{{ number_format($application->amount, 2) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @elseif($booking->service === 'manual')
    {{-- Create Invoice: one row per service line (a visa line: its applicants, route and visa) --}}
    @php
        $fieldLabels = [
            'airline' => 'Airline', 'flight_no' => 'Flight No', 'from' => 'From', 'to' => 'To',
            'departure_date' => 'Departure', 'return_date' => 'Return', 'pnr' => 'PNR',
            'hotel_name' => 'Hotel', 'city' => 'City', 'check_in' => 'Check-in', 'check_out' => 'Check-out',
            'rooms' => 'Rooms', 'board' => 'Board', 'provider' => 'Provider', 'policy_no' => 'Policy No',
            'start_date' => 'From', 'end_date' => 'To', 'description' => 'Description', 'date' => 'Date',
            'pickup' => 'Pick-up', 'drop_off' => 'Drop-off', 'car_type' => 'Car', 'passengers' => 'Persons',
            'visa_country' => 'Country', 'visa_type' => 'Visa',
        ];
        $manualItems = $details['items'] ?? [];
        $otherTax = collect($manualItems)->reject(fn ($i) => ($i['service'] ?? '') === 'flight' && !empty($i['flight']))->sum('tax') > 0;
    @endphp
    @php
        $isFlightBlock = fn ($item) => ($item['service'] ?? '') === 'flight' && !empty($item['flight']);
        $flightItems = collect($manualItems)->filter($isFlightBlock)->values();
        // Visa lines: shown like the visa's own invoice (see DocumentSignService::visaBlocks)
        $visaBlocks = $visaBlocks ?? [];
        $isVisaBlock = fn ($item, $i) => ($item['service'] ?? '') === 'visa' && isset($visaBlocks[$i]);
        $otherItems = collect($manualItems)->reject(fn ($item, $i) => $isFlightBlock($item) || $isVisaBlock($item, $i))->values();
        $otherTax = $otherItems->sum('tax') > 0;
        $segFilled = fn ($seg) => trim(($seg['airline'] ?? '').($seg['flight_no'] ?? '').($seg['from'] ?? '').($seg['to'] ?? '')) !== '';
        $flWhen = fn ($v) => $v ? \Illuminate\Support\Carbon::parse($v)->format('d/m/Y h:i A') : '';
        $flDate = fn ($v) => $v ? \Illuminate\Support\Carbon::parse($v)->format('d/m/Y') : '';
        $journeyLabels = ['one_way' => 'ONE WAY', 'return' => 'RETURN', 'round_trip' => 'RETURN', 'multi_city' => 'MULTI CITY'];
    @endphp

    {{-- Flights: passengers, references, then each segment (like an airline itinerary) --}}
    @foreach($flightItems as $item)
        @php
            $fl = $item['flight'];
            $journeyKey = $fl['journey'] ?? 'one_way';
            $segmentRows = collect(['outbound', 'inbound'])
                ->flatMap(function ($dir) use ($fl, $segFilled) {
                    $list = collect($fl[$dir] ?? []);
                    $stops = max(0, $list->count() - 1); // stops on that direction
                    return $list->filter($segFilled)->map(fn ($seg) => $seg + ['_stops' => $stops, '_dir' => $dir]);
                })->values();
            $refs = array_filter([
                'AIRLINE REF.' => $fl['airline_ref'] ?? '',
                'PNR' => $fl['pnr'] ?? '',
                'UN PNR' => $fl['universal_pnr'] ?? '',
                'E-TICKET' => $fl['eticket'] ?? '',
                'BOOKING DATE' => $flDate($fl['booking_date'] ?? ''),
            ]);
        @endphp
        <div class="section-header">FLIGHT</div>

        <p style="margin: 6px 0 4px; font-weight: 700; font-size: 12px;">1. Passenger Details</p>
        <table class="table">
            <thead>
                <tr>
                    <th style="width: 50px;">S#</th>
                    <th>PAX TYPE</th>
                    <th>FIRST NAME / TITLE</th>
                    <th>LAST NAME</th>
                    @if(collect($fl['passengers'] ?? [])->contains(fn ($p) => !empty($p['ticket_no'])))
                        <th>TICKET NO</th>
                    @endif
                </tr>
            </thead>
            <tbody>
                @foreach($fl['passengers'] ?? [] as $n => $p)
                    <tr>
                        <td>{{ $n + 1 }}@if($n === 0) *@endif</td>
                        <td>{{ strtoupper($p['pax_type'] ?? 'ADULT') }}</td>
                        <td>{{ strtoupper(trim(($p['first_name'] ?? '').(!empty($p['title']) ? ' / '.$p['title'] : ''))) }}</td>
                        <td>{{ strtoupper($p['last_name'] ?? '') }}</td>
                        @if(collect($fl['passengers'] ?? [])->contains(fn ($x) => !empty($x['ticket_no'])))
                            <td>{{ strtoupper($p['ticket_no'] ?? '') }}</td>
                        @endif
                    </tr>
                @endforeach
            </tbody>
        </table>
        <p style="font-size: 10px; margin: -6px 0 12px;">Note :- * denotes the lead passenger</p>

        <p style="margin: 10px 0 2px; font-weight: 700; font-size: 12px;">FLIGHT DETAILS ({{ $journeyLabels[$journeyKey] ?? 'ONE WAY' }})</p>
        @if($refs)
            <p style="font-size: 11px; margin: 0 0 6px;">
                @foreach($refs as $refLabel => $refValue)
                    @if(!$loop->first) &nbsp;|&nbsp; @endif<strong>{{ $refLabel }} :</strong> {{ strtoupper($refValue) }}
                @endforeach
            </p>
        @endif

        @if($segmentRows->isNotEmpty())
            <table class="table" style="font-size: 11px;">
                <thead>
                    <tr>
                        <th>AIRLINE</th>
                        <th>DEPARTURE</th>
                        <th>ARRIVAL</th>
                        <th>CLASS</th>
                        <th>BAGGAGE</th>
                        <th>DURATION</th>
                        @if($journeyKey !== 'multi_city')
                            <th>STOPS</th>
                        @endif
                    </tr>
                </thead>
                <tbody>
                    @foreach($segmentRows as $seg)
                        <tr>
                            <td>
                                {{ strtoupper($seg['airline'] ?? '') }}
                                @if(!empty($seg['flight_no']))<br>FLIGHT NO :- {{ strtoupper($seg['flight_no']) }}@endif
                            </td>
                            <td>
                                {{ $seg['from'] ?? '' }}
                                @if(!empty($seg['from_country']))<br>{{ strtoupper($seg['from_country']) }}@endif
                                @if(!empty($seg['departure']))<br>{{ $flWhen($seg['departure']) }}@endif
                                <br>TERMINAL :- {{ ($seg['from_terminal'] ?? '') !== '' ? $seg['from_terminal'] : '-' }}
                            </td>
                            <td>
                                {{ $seg['to'] ?? '' }}
                                @if(!empty($seg['to_country']))<br>{{ strtoupper($seg['to_country']) }}@endif
                                @if(!empty($seg['arrival']))<br>{{ $flWhen($seg['arrival']) }}@endif
                                <br>TERMINAL :- {{ ($seg['to_terminal'] ?? '') !== '' ? $seg['to_terminal'] : '-' }}
                            </td>
                            <td>{{ strtoupper($seg['travel_class'] ?? '') }}</td>
                            <td>{{ ($seg['baggage'] ?? '') !== '' ? strtoupper($seg['baggage']) : '-' }}</td>
                            <td>{{ ($seg['duration'] ?? '') !== '' ? $seg['duration'] : '-' }}</td>
                            @if($journeyKey !== 'multi_city')
                                <td>{{ $seg['_stops'] }}</td>
                            @endif
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

        <p style="text-align: right; font-size: 12px; margin: 0 0 18px;">
            @if((float) ($item['service_charge'] ?? 0) > 0)
                Fare: {{ $currency }}{{ number_format((float) ($item['fee'] ?? 0), 2) }} &nbsp;·&nbsp;
                Service Charge: {{ $currency }}{{ number_format((float) $item['service_charge'], 2) }} &nbsp;·&nbsp;
            @endif
            <strong>Total: <span class="text-light-blue">{{ $currency }}{{ number_format((float) ($item['amount'] ?? 0), 2) }}</span></strong>
        </p>
    @endforeach

    {{-- Visa lines: one row per applicant, same as the visa invoice --}}
    @foreach($visaBlocks as $vb)
        <div class="section-header">VISA SERVICES</div>
        <table class="table">
            <thead>
                <tr>
                    <th>APPLICANT NAME</th>
                    <th>COUNTRY</th>
                    <th>VISA TYPE</th>
                    <th>VISA FEES</th>
                    <th>SERVICE CHARGE</th>
                    @if($vb['show_vat'])
                        <th>VAT CHARGE</th>
                    @endif
                    <th>AMOUNT</th>
                </tr>
            </thead>
            <tbody>
                @foreach($vb['rows'] as $row)
                    <tr>
                        <td>{{ strtoupper($row['name']) }}</td>
                        <td>{{ strtoupper($vb['origin'] ?? 'N/A') }} <br>
                            To <br>
                            {{ strtoupper($vb['destination'] ?? 'N/A') }}
                        </td>
                        <td>
                            {{ strtoupper($vb['visa_name'] ?? 'N/A') }}<br>
                            {{ strtoupper($vb['visa_type'] ?? 'N/A') }}
                        </td>
                        <td>{{ $currency }}{{ number_format($vb['fee'], 2) }}</td>
                        <td>{{ $currency }}{{ number_format($vb['service'], 2) }}</td>
                        @if($vb['show_vat'])
                            <td>{{ $currency }}{{ number_format($vb['tax'], 2) }}</td>
                        @endif
                        <td>{{ $currency }}{{ number_format($row['amount'], 2) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endforeach

    @if($otherItems->isNotEmpty())
    <div class="section-header">{{ !empty($details['package']) ? 'PACKAGE SERVICES' : 'SERVICES' }}</div>
    <table class="table">
        <thead>
            <tr>
                <th>SERVICE</th>
                <th>DETAILS</th>
                <th>FEES</th>
                <th>SERVICE CHARGE</th>
                @if($otherTax)
                    <th>VAT CHARGE</th>
                @endif
                <th>AMOUNT</th>
            </tr>
        </thead>
        <tbody>
            @foreach($otherItems as $item)
                <tr>
                    <td>{{ strtoupper($item['label'] ?? $item['service']) }}</td>
                    <td>
                        @if(($item['service'] ?? '') === 'visa')
                            @foreach($item['applicants'] ?? [] as $applicant)
                                {{ strtoupper($applicant['name'] ?? '') }}@if(!empty($applicant['passport_number'])) ({{ strtoupper($applicant['passport_number']) }})@endif<br>
                            @endforeach
                            {{ strtoupper($item['fields']['visa_country'] ?? '') }} · {{ strtoupper($item['fields']['visa_type'] ?? '') }}
                        @else
                            @foreach(($item['fields'] ?? []) as $key => $value)
                                @if($value !== '' && $value !== null)
                                    <strong>{{ strtoupper($fieldLabels[$key] ?? str_replace('_', ' ', $key)) }}:</strong> {{ strtoupper($value) }}<br>
                                @endif
                            @endforeach
                        @endif
                    </td>
                    <td>{{ $currency }}{{ number_format((float) ($item['fee'] ?? 0), 2) }}</td>
                    <td>{{ $currency }}{{ number_format((float) ($item['service_charge'] ?? 0), 2) }}</td>
                    @if($otherTax)
                        <td>{{ $currency }}{{ number_format((float) ($item['tax'] ?? 0), 2) }}</td>
                    @endif
                    <td>{{ $currency }}{{ number_format((float) ($item['amount'] ?? 0), 2) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @endif
    @endif

    <h5 style="text-align: right; margin-top: 15px;"><strong>Total: <span class="text-light-blue">{{ $currency }}{{ number_format($price, 2) }}</span></strong></h5>

    <div style="margin-top: 20px;">
        <h4><strong>Payment Details</strong></h4>
        <table class="paymenttable table">
            <thead>
                <tr>
                    <th>PAYMENT MODE</th>
                    <th>AMOUNT</th>
                    <th>DATE</th>
                </tr>
            </thead>
            <tbody>
                @forelse($paymentRows as [$mode, $amount, $paidOn, $last4])
                    <tr>
                        <td>{{ strtoupper(str_replace('_', ' ', $mode)) }}@if($last4) (**** {{ $last4 }})@endif</td>
                        <td>{{ $currency }} {{ number_format($amount, 2) }}</td>
                        <td>{{ \Carbon\Carbon::parse($paidOn)->format('d-m-Y') }}</td>
                    </tr>
                @empty
                    @if(empty($paymentDiscounts))
                    <tr>
                        <td colspan="3" style="text-align:center; color:#6c757d;">No payment received yet</td>
                    </tr>
                    @endif
                @endforelse
                @foreach($paymentDiscounts as [$discountAmount, $discountNote, $discountOn])
                    <tr>
                        <td>DISCOUNT{{ $discountNote ? ' (' . strtoupper($discountNote) . ')' : '' }}</td>
                        <td>- {{ $currency }} {{ number_format($discountAmount, 2) }}</td>
                        <td>{{ \Carbon\Carbon::parse($discountOn)->format('d-m-Y') }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        {{-- Paid so far and the balance still to pay (not on a refunded invoice: its CANCELLATION part says what's left) --}}
        @if(empty($details['refund']))
        <table style="border:none; margin-left:auto; margin-top:8px; min-width:280px;">
            <tr>
                <td style="border:none; text-align:right; font-weight:bold; padding:3px 8px;">Invoice Total:</td>
                <td style="border:none; text-align:right; padding:3px 0;">{{ $currency }}{{ number_format($price, 2) }}</td>
            </tr>
            @if($discountGiven > 0)
            <tr>
                <td style="border:none; text-align:right; font-weight:bold; padding:3px 8px;">Discount:</td>
                <td style="border:none; text-align:right; padding:3px 0;">- {{ $currency }}{{ number_format($discountGiven, 2) }}</td>
            </tr>
            @endif
            <tr>
                <td style="border:none; text-align:right; font-weight:bold; padding:3px 8px;">Amount Paid:</td>
                <td style="border:none; text-align:right; padding:3px 0; color:#198754;">{{ $currency }}{{ number_format($amountPaid, 2) }}</td>
            </tr>
            <tr>
                <td style="border:none; border-top:1px solid #ccc; text-align:right; font-weight:bold; padding:5px 8px; font-size:16px;">Balance Due:</td>
                <td style="border:none; border-top:1px solid #ccc; text-align:right; padding:5px 0; font-weight:bold; font-size:16px; color:{{ $balanceDue > 0 ? '#dc3545' : '#198754' }};">{{ $currency }}{{ number_format($balanceDue, 2) }}</td>
            </tr>
            <tr>
                <td colspan="2" style="border:none; text-align:right; padding-top:6px;">
                    <span style="display:inline-block; padding:3px 12px; border-radius:4px; font-weight:bold; font-size:12px; letter-spacing:0.5px; color:#fff; background: {{ $statusColor }};">{{ $paymentStatus }}</span>
                </td>
            </tr>
        </table>
        @endif
    </div>



   {{-- Refunded: the CANCELLATION part — on the client's copy only once "Display" is chosen --}}
   @if(!empty($details['refund']) && (empty($forClient) || !empty($details['refund']['show_to_client'])))
    @php
        $refund = $details['refund'];
        $refundMode = \App\Services\InvoiceService::PAYMENT_MODES[$refund['mode'] ?? 'bank_transfer'] ?? 'Bank Transfer';
        $kept = (float) ($refund['paid_amount'] ?? 0) - (float) ($refund['refund_amount'] ?? 0);
    @endphp
    <div style="margin-top: 25px;">
        <h3 style="font-size: 22px; font-weight: 700; color: #26ace2; margin-bottom: 10px;">CANCELLATION:</h3>
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:30px;">
            <table class="paymenttable table" style="width:auto; min-width:300px;">
                <thead>
                    <tr>
                        <th>PAYMENT REFUND MODE</th>
                        <th>AMOUNT</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>{{ $refundMode }}</td>
                        <td>{{ $currency }}{{ number_format((float) $refund['refund_amount'], 2) }}</td>
                    </tr>
                </tbody>
            </table>
            <table style="border:none; margin-left:auto;">
                <tr>
                    <td style="border:none; text-align:right; font-weight:bold; padding:2px 6px;">Cancellation and other Charges:</td>
                    <td style="border:none; text-align:right; padding:2px 0;">{{ $currency }}{{ number_format((float) $refund['total_charges'], 2) }}</td>
                </tr>
                <tr>
                    <td style="border:none; text-align:right; font-weight:bold; padding:2px 6px;">Total Refund Due:</td>
                    <td style="border:none; text-align:right; padding:2px 0;">{{ $currency }}{{ number_format((float) $refund['refund_amount'], 2) }}</td>
                </tr>
                <tr>
                    <td style="border:none; text-align:right; font-weight:bold; padding:2px 6px;">Issued Date:</td>
                    <td style="border:none; text-align:right; padding:2px 0;">{{ \Carbon\Carbon::parse($refund['at'])->format('d F Y') }}</td>
                </tr>
                <tr>
                    <td style="border:none; text-align:right; font-weight:bold; padding:2px 6px;">Invoice Balance:</td>
                    <td style="border:none; text-align:right; padding:2px 0;">{{ $currency }}{{ number_format($kept, 2) }}</td>
                </tr>
                @if(!empty($refund['remarks']))
                    <tr>
                        <td style="border:none; text-align:right; font-weight:bold; padding:10px 6px 2px;" colspan="2">Remarks:</td>
                    </tr>
                    <tr>
                        <td style="border:none; text-align:right; padding:2px 0;" colspan="2">{{ $refund['remarks'] }}</td>
                    </tr>
                @endif
            </table>
        </div>
    </div>
   @endif

   @if(!empty($booking->invoice_remark))
    <div style="margin-top: 40px;">
        <h4>Remark</h4>
        {{-- Cleaned to basic formatting when it was saved --}}
        <div>{!! $booking->invoice_remark !!}</div>

    </div>
    @endif

    <div class="terms-section page-break-before">
        <h4>Terms and Conditions</h4>
        <ul>
            @foreach ($terms as $term)
                <li>
                    <strong>{{ $term['heading'] }}</strong><br>
                    {{ $term['description'] }}
                </li>
            @endforeach
        </ul>
    </div>

    {{-- The client's signature: kept, but hidden on the invoice (remove display:none to show it again) --}}
    <div class="signature-section" style="display: none;">
        @if($signature?->isSigned())
            <img src="{{ $signature->signature_data }}" alt="Signature" style="height: 80px; max-width: 260px;"><br>
            <div class="signature-line" style="margin-top: 0;">
                {{ strtoupper($signature->signer_name) }}<br>
                <small>Signed {{ $signature->signed_at->format('d F Y, H:i') }}</small>
            </div>
        @endif
    </div>

    <div style="margin-top: 50px; text-align: center; color: #666; font-size: 12px; padding-top: 20px; border-top: 1px solid #26ace2;">
        <section class="footer">
            <div class="row" style="display: flex; justify-content: space-between; margin: 0;">
                <div class="col-md-6" style="flex: 1; text-align: left;">
                    <img src="{{ $brand['logo'] ?: asset('assets/images/logo.png') }}" style="height: 90px; max-width: 300px; width: auto; object-fit: contain;" alt="">
                </div>
                <div class="col-md-6" style="flex: 1; text-align: right;">
                    <img src="https://seeklogo.com/images/I/information-commissioners-office-logo-1743AEAE1C-seeklogo.com.png" style="height: 40px; width: auto;" alt="">
                </div>
            </div>
        </section>
    </div>

    <div class="button-section no-print">
        <button onclick="printInvoice()" class="print-button">
            <i class="fas fa-print"></i> Print Invoice
        </button>
    </div>
</div>
</div>
</div>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@4.6.0/dist/js/bootstrap.bundle.min.js"></script>
    <script>
    function printInvoice() {
        window.print();
    }
    </script>
</body>
</html>
