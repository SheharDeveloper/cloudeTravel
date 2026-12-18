import { usePage } from '@inertiajs/react';

/**
 * On the visa steps while Create Invoice waits for a visa: the booked visa is
 * added to that invoice. "Back to invoice" leaves without booking.
 */
export default function InvoiceDraftBanner() {
    const { invoiceDraftOpen } = usePage().props as unknown as { invoiceDraftOpen?: boolean };
    if (!invoiceDraftOpen) return null;

    return (
        <div className="alert alert-primary d-flex justify-content-between align-items-center py-2 mb-3">
            <span><i className="fa-solid fa-file-invoice me-2"></i>Booking a visa for the invoice you're creating: it's added to that invoice when booked.</span>
            <a href="/admin/invoices/create/back" className="btn btn-sm btn-outline-primary">Back to invoice</a>
        </div>
    );
}
