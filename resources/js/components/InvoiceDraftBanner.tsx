import { usePage } from '@inertiajs/react';

/**
 * On the visa steps while Create Invoice waits for a visa: the booked visa is
 * added to that invoice. "Back to invoice" leaves without booking.
 * From the Edit of a saved invoice ("Edit Visa"): saving the visa returns there.
 */
export default function InvoiceDraftBanner() {
    const { invoiceDraftOpen, invoiceDraftVisaEdit } = usePage().props as unknown as {
        invoiceDraftOpen?: boolean;
        invoiceDraftVisaEdit?: { visa: string; invoice: string | null } | null;
    };
    if (!invoiceDraftOpen) return null;

    return (
        <div className="alert alert-primary d-flex justify-content-between align-items-center py-2 mb-3">
            <span>
                <i className="fa-solid fa-file-invoice me-2"></i>
                {invoiceDraftVisaEdit
                    ? <>Editing the visa of invoice <strong>{invoiceDraftVisaEdit.invoice}</strong>: save it on the last step to go back to the invoice.</>
                    : <>Booking a visa for the invoice you're creating: it's added to that invoice when booked.</>}
            </span>
            <a href="/admin/invoices/create/back" className="btn btn-sm btn-outline-primary">Back to invoice</a>
        </div>
    );
}
