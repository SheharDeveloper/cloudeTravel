/**
 * Mobile look for every home search form (Flights, Hotels, Package, Visa,
 * Airport Transport): full-width boxes with the label inside the box above the
 * value and the icon on the left; From / To joined into one box with a swap
 * button. Desktop is unchanged.
 *
 * The forms mark their parts with:
 *   ct-row   a row of fields          ct-field  one field (label + box)
 *   ct-box   the bordered box          ct-icon   the field's icon
 *   ct-pair  a From / To row           ct-swap   its swap button
 *   ct-search-btn  the search button   ct-mobile-only  shown on phones only
 */
export const SEARCH_FORM_STYLES = `
.ct-mobile-only { display: none !important; }

@media (max-width: 768px) {
    .ct-mobile-only { display: flex !important; }

    /* One field per row */
    .ct-row {
        grid-template-columns: 1fr !important;
        gap: 12px !important;
        margin-bottom: 12px !important;
    }
    .ct-field { position: relative !important; width: 100% !important; margin: 0 !important; }

    /* Label inside the box, above the value */
    .ct-field > label {
        position: absolute !important;
        top: 10px !important;
        left: 46px !important;
        right: 44px !important;
        z-index: 6 !important;
        margin: 0 !important;
        padding: 0 !important;
        display: block !important;
        font-size: 11px !important;
        line-height: 14px !important;
        font-weight: 700 !important;
        color: #1f2937 !important;
        letter-spacing: 0.4px !important;
        text-transform: uppercase !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
    }

    /* The box: taller, value under the label, icon on the left */
    .ct-box {
        position: relative;
        box-sizing: border-box !important;
        width: 100% !important;
        height: auto !important;
        min-height: 62px !important;
        padding-top: 25px !important;
        padding-bottom: 8px !important;
        padding-left: 46px !important;
        border: 1px solid #d6dbe1 !important;
        border-radius: 10px !important;
        background-color: #fff;
        font-size: 15px !important;
        line-height: 1.3 !important;
        text-align: left !important;
    }
    .ct-box > div, .ct-box > span:not(.ct-icon) { font-size: 15px !important; }
    .ct-box div div { font-size: 14px !important; }
    input[type="date"].ct-box, input[type="time"].ct-box, select.ct-box { line-height: 1.3 !important; }
    input[type="date"].ct-box::-webkit-date-and-time-value,
    input[type="time"].ct-box::-webkit-date-and-time-value { text-align: left; }

    .ct-icon {
        position: absolute !important;
        left: 15px !important;
        top: 31px !important;
        transform: translateY(-50%) !important;
        margin: 0 !important;
        width: 20px;
        display: flex !important;
        align-items: center;
        justify-content: center;
        font-size: 17px !important;
        color: #0499ff !important;
        z-index: 5 !important;
        pointer-events: none;
    }

    /* From / To joined into one box, swap button on the right */
    .ct-row.ct-pair, div.ct-row.ct-pair[class] { gap: 0 !important; row-gap: 0 !important; position: relative !important; }
    .ct-pair > :first-child .ct-box { border-bottom-left-radius: 0 !important; border-bottom-right-radius: 0 !important; }
    .ct-pair > :nth-child(2) .ct-box { border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; margin-top: -1px !important; }
    .ct-pair > :nth-child(3):not(.ct-swap) { margin-top: 12px !important; }
    .ct-pair > :nth-child(-n+2) .fa-chevron-down { display: none !important; }
    .ct-swap {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        position: absolute !important;
        left: auto !important;
        right: 14px !important;
        top: 61px !important;
        margin: 0 !important;
        transform: translateY(-50%) !important;
        width: 38px !important;
        min-width: 38px !important;
        max-width: 38px !important;
        height: 38px !important;
        padding: 0 !important;
        border-radius: 10px !important;
        background: #fff !important;
        border: 1px solid #d6dbe1 !important;
        box-shadow: 0 2px 6px rgba(0,0,0,0.06) !important;
        z-index: 8 !important;
        font-size: 0 !important;
    }
    .ct-swap::after { content: "\\21C5"; font-size: 18px; font-weight: 700; color: #0499ff; }

    /* Calendar fits the phone: months one under the other */
    .ct-calendar {
        min-width: 0 !important;
        width: calc(100vw - 28px) !important;
        max-width: 440px !important;
        padding: 14px !important;
        left: 50% !important;
        transform: translateX(-50%) !important;
    }
    .ct-cal-months { flex-direction: column !important; gap: 14px !important; }
    .ct-cal-wrap { width: 100% !important; left: 0 !important; right: 0 !important; }
    .ct-calendar button { width: auto !important; max-width: none !important; }

    /* Small buttons keep their size (a page rule makes buttons full width) */
    button[style*="width: 36px"] { width: 36px !important; min-width: 36px !important; max-width: 36px !important; }
    .ct-auto-w { width: auto !important; }

    .ct-search-btn {
        width: 100% !important;
        min-width: 0 !important;
        padding: 0 16px !important;
        height: 52px !important;
        font-size: 15px !important;
        letter-spacing: 1px;
    }
}
`;
