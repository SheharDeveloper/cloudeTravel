<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ServiceBooking;
use App\Services\ApplicationFormService;
use App\Services\ContactInfoService;
use App\Services\DocumentSignService;
use App\Services\VisaApplicationService;
use App\Services\ApplicationDocumentService;
use App\Services\VisaRequirementsService;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Bookings made from the admin side (visa, flight, hotel…), each with its
 * invoice number and one application per passenger. An agency sees only its
 * own; the superadmin only the ones it made itself.
 */
class ServiceBookingController extends Controller
{
    public function __construct(
        protected ContactInfoService $contactInfoService,
        protected VisaRequirementsService $requirementsService,
        protected DocumentSignService $signService,
        protected ApplicationFormService $formService,
        protected VisaApplicationService $applicationService,
        protected ApplicationDocumentService $documentService,
        protected \App\Services\InvoiceService $invoiceService,
    ) {
    }

    public function index(Request $request)
    {
        $filters = [
            'service' => (string) $request->query('service', ''),
            'status' => (string) $request->query('status', ''),
            'search' => trim((string) $request->query('search', '')),
        ];

        // Visa Applications: every application (one per passenger) of the
        // owner's visa bookings past pending, not the bookings themselves
        if ($filters['service'] === 'visa' && $filters['status'] === 'not_pending') {
            return $this->visaApplications($filters);
        }

        // Home Booking Requests tab: the enquiries sent from this agency's home
        // page search forms (the superadmin: every agency's)
        $homeRequests = \App\Models\Booking::visibleToViewer();
        $homeRequestCount = (clone $homeRequests)->count();

        if ($request->query('tab') === 'requests') {
            $requests = $homeRequests
                ->with('owner')
                ->when($filters['service'] !== '', fn ($q) => $q->where('type', $filters['service']))
                ->when($filters['status'] !== '', fn ($q) => $q->where('status', $filters['status']))
                ->when($filters['search'] !== '', fn ($q) => $q->where(fn ($q) => $q
                    ->where('first_name', 'like', "%{$filters['search']}%")
                    ->orWhere('email', 'like', "%{$filters['search']}%")
                    ->orWhere('phone', 'like', "%{$filters['search']}%")))
                ->latest()
                ->paginate(15)
                ->withQueryString();

            return Inertia::render('Admin/ServiceBookings/Index', [
                'tab' => 'requests',
                'requests' => $requests,
                'homeRequestCount' => $homeRequestCount,
                'showAgency' => ! \Illuminate\Support\Facades\Auth::guard('agency')->check(),
                'filters' => $filters,
            ]);
        }

        $bookings = $this->owned()
            // Quote invoices live on their quote's Invoice tab, not in this list
            ->where('service', '!=', \App\Services\TravelQuote\QuoteInvoiceService::SERVICE)
            // Create Invoice invoices are invoices (Invoices page), not bookings
            ->where('service', '!=', \App\Services\ManualInvoiceService::SERVICE)
            ->with('client:id,uid,name,email')
            ->withCount('applications')
            ->when($filters['service'] !== '', fn ($q) => $q->where('service', $filters['service']))
            // "not_pending" is what the Visa Applications page lists: everything past pending
            ->when($filters['status'] === 'not_pending', fn ($q) => $q->where('status', '!=', 'pending'))
            ->when(! in_array($filters['status'], ['', 'not_pending'], true), fn ($q) => $q->where('status', $filters['status']))
            ->when($filters['search'] !== '', function ($q) use ($filters) {
                $q->where(function ($q) use ($filters) {
                    $q->where('invoice_number', 'like', "%{$filters['search']}%")
                        ->orWhereHas('client', fn ($c) => $c->where('name', 'like', "%{$filters['search']}%"))
                        ->orWhereHas('applications', fn ($a) => $a
                            ->where('first_name', 'like', "%{$filters['search']}%")
                            ->orWhere('last_name', 'like', "%{$filters['search']}%"));
                });
            })
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Admin/ServiceBookings/Index', [
            'tab' => 'bookings',
            'bookings' => $bookings,
            'homeRequestCount' => $homeRequestCount,
            'filters' => $filters,
        ]);
    }

    private function visaApplications(array $filters)
    {
        return Inertia::render('Admin/ServiceBookings/Applications', [
            'applications' => $this->applicationService->visaApplications($filters['search']),
            'filters' => $filters,
        ]);
    }

    /** Superadmin: every visa application agencies have sent to the admin. */
    public function agencyApplications(Request $request)
    {
        abort_unless(VisaApplicationService::isAdminSide('view'), 403);
        $search = trim((string) $request->query('search', ''));

        return Inertia::render('Admin/ServiceBookings/Applications', [
            'applications' => $this->applicationService->agencyApplications($search),
            'filters' => ['service' => 'visa', 'status' => 'sent', 'search' => $search],
            'adminList' => true,
        ]);
    }

    /** "Send to Admin": an agency hands its submitted application to the superadmin. */
    public function sendToAdmin(string $uid)
    {
        $application = $this->applicationService->sendToAdmin(
            $this->applicationService->findOwned($uid),
            \Illuminate\Support\Facades\Auth::guard('agency')->user() ?? \Illuminate\Support\Facades\Auth::guard('web')->user(),
        );

        return back()->with('success', "Application {$application->application_number} sent to the admin.");
    }

    /** Processing (superadmin): changes the application's status — In Process, Update Done, Approved… */
    public function updateApplicationStatus(Request $request, string $uid)
    {
        abort_unless(VisaApplicationService::isAdminSide('edit'), 403);
        $validated = $request->validate([
            'status' => ['required', \Illuminate\Validation\Rule::in(array_keys(VisaApplicationService::STATUSES))],
            // Required for Rejected: the reason
            'comment' => 'required_if:status,rejected|nullable|string|max:2000',
        ], [
            'comment.required_if' => 'Enter the reason for rejecting the application.',
        ]);

        $application = $this->applicationService->changeStatus(
            $this->applicationService->findViewable($uid),
            $validated['status'],
            \Illuminate\Support\Facades\Auth::guard('web')->user(),
            $validated['comment'] ?? null,
        );

        return back()->with('success', 'Application status changed to ' . VisaApplicationService::STATUSES[$application->status] . '.');
    }

    /**
     * One application ("View Application"): the applicant, their booking's
     * payment summary, and the others travelling on the same booking. The
     * superadmin can also open applications agencies have sent to the admin.
     */
    public function showApplication(string $uid)
    {
        $application = $this->applicationService->findViewable($uid);
        $application->load('booking.owner');

        // The applicant, the booking and the others on it (application / booking / members)
        return Inertia::render('Admin/ServiceBookings/ApplicationShow', $this->applicationService->details($application) + [
            // "Fill Application": the visa's configured sections and fields, and the answers so far
            'form' => $this->formService->formFor($application),
            // Send to Admin: what the viewer may do, and when it was sent
            'access' => $this->applicationService->access($application),
            'sent' => $this->applicationService->sentInfo($application),
            // Share Application (the agency's own application): the link and the email that opens it
            'share' => $this->applicationService->isOwner($application) ? [
                'url' => app(\App\Services\SharedApplicationService::class)->shareUrl($application),
                'email' => app(\App\Services\SharedApplicationService::class)->email($application),
                'email_otp' => app(\App\Services\SharedApplicationService::class)->emailOtpEnabled(),
            ] : null,
            // Visa Updation Log Data: changes made to the submitted form
            'logs' => $this->applicationService->logs($application),
            // Upload Document: the requested documents and their files; the superadmin requests them
            'documents' => $this->documentService->forApplication($application),
            'canRequestDocuments' => VisaApplicationService::isAdminSide('edit'),
            // The "Form" and "Processing" tabs are for the superadmin only
            'isSuperadmin' => VisaApplicationService::isAdminSide('edit'),
            // Processing: the statuses the superadmin can choose from
            'statuses' => VisaApplicationService::STATUSES,
            // B2B Invoice (superadmin → the agency): the invoice, or the superadmin's price to generate it
            'b2b' => $this->b2bFor($application),
            // Final Document: what the superadmin uploaded at the "Final Document" status
            'finalDocuments' => app(\App\Services\ApplicationFinalDocumentService::class)->forApplication($application),
            // Form: the PDF forms assigned to this application's visa (null = no "form.view" permission)
            'pdfForms' => ($pdfForms = app(\App\Services\PdfFormService::class))->can('view')
                ? $pdfForms->assignedTo(\App\Models\Visa::where('uid', $application->booking?->details['visa_uid'] ?? null)->first(), $application)
                : null,
            'pdfFormsVisaUid' => $application->booking?->details['visa_uid'] ?? null,
            'canAssignForms' => $pdfForms->can('edit'),
        ]);
    }

    /** Form tab: this applicant's answers by field slug, to fill an assigned PDF form (JSON). */
    public function formValues(string $uid)
    {
        abort_unless(app(\App\Services\PdfFormService::class)->can('view'), 403);
        $application = $this->applicationService->findViewable($uid);

        $formService = app(\App\Services\ApplicationFormService::class);

        return response()->json([
            'values' => $formService->valuesBySlug($application),
            // Uploaded images (e.g. the photo), to draw in a form's image boxes
            'images' => collect($formService->imagesBySlug($application))
                ->map(fn ($f) => "/admin/visa-applications/{$uid}/form/file?" . http_build_query(['path' => $f['path'], 'name' => $f['name']]))
                ->all(),
        ]);
    }

    /** What was typed / added on this application's copy of a PDF form (the latest, JSON). */
    public function pdfFormEdits(string $uid, string $form)
    {
        abort_unless(app(\App\Services\PdfFormService::class)->can('view'), 403);
        $application = $this->applicationService->findViewable($uid);
        $pdfForm = \App\Models\PdfForm::where('uid', $form)->firstOrFail();
        $stored = \App\Models\PdfFormApplicationValue::where(['booking_application_id' => $application->id, 'pdf_form_id' => $pdfForm->id])->value('values') ?? [];
        $stored = is_array($stored) ? $stored : (json_decode((string) $stored, true) ?: []);

        return response()->json([
            'edits' => (object) collect($stored)->except('_custom')->all(),
            'custom' => array_values($stored['_custom'] ?? []),
        ]);
    }

    /**
     * Form tab → Edit → Save: what was typed on this application's copy of a
     * PDF form (box id => text). Only this application's PDF changes; its
     * answers (Fill Application) stay as they are.
     */
    public function savePdfFormEdits(Request $request, string $uid, string $form)
    {
        abort_unless(app(\App\Services\PdfFormService::class)->can('view'), 403);
        $application = $this->applicationService->findViewable($uid);
        $pdfForm = \App\Models\PdfForm::where('uid', $form)->firstOrFail();

        $validated = $request->validate([
            'values' => 'present|array|max:2000',
            'values.*' => 'nullable|string|max:500',
            // Texts added anywhere on the page (Add text)
            'custom' => 'nullable|array|max:300',
            'custom.*.id' => 'nullable|string|max:30',
            'custom.*.page' => 'required|integer|min:1',
            'custom.*.x' => 'required|numeric',
            'custom.*.y' => 'required|numeric',
            'custom.*.size' => 'nullable|numeric|min:5|max:30',
            'custom.*.text' => 'nullable|string|max:500',
            'custom.*.font' => 'nullable|in:helvetica,times,courier',
            'custom.*.bold' => 'nullable|boolean',
            'custom.*.italic' => 'nullable|boolean',
        ]);
        $saved = app(\App\Services\PdfFormService::class)->saveEdits($application, $pdfForm, $validated['values'], $validated['custom'] ?? []);

        return response()->json(['edits' => (object) $saved['edits'], 'custom' => $saved['custom']]);
    }

    /** Final Document: the superadmin uploads the final documents, once the application is at "Final Document". */
    public function uploadFinalDocuments(Request $request, string $uid)
    {
        abort_unless(VisaApplicationService::isAdminSide('edit'), 403);
        $application = $this->applicationService->findViewable($uid);
        // Open once the application is approved (or at "Final Document")
        if (! in_array($application->status, ['approved', 'final_document'], true)) {
            return back()->withErrors(['file' => 'Set the application to "Approved" (or "Final Document") in Processing first.']);
        }

        $validated = $request->validate([
            'document_name' => 'required|string|max:150',
            'file' => 'required|file|max:20480|mimes:pdf,jpg,jpeg,png,webp,doc,docx',
        ], [
            'document_name.required' => 'Enter the document name.',
            'file.required' => 'Choose the file to upload.',
            'file.max' => 'The file may be up to 20 MB.',
            'file.mimes' => 'Upload a PDF, image (JPG, PNG, WEBP) or Word file.',
        ]);

        $actor = \Illuminate\Support\Facades\Auth::guard('web')->user();
        app(\App\Services\ApplicationFinalDocumentService::class)->upload($application, $validated['document_name'], $request->file('file'), $actor);

        return back()->with('success', 'Final document uploaded.');
    }

    /** The application page's B2B Invoice data: for the superadmin and the agency, on an agency's visa booking. */
    private function b2bFor(\App\Models\BookingApplication $application): ?array
    {
        $b2b = app(\App\Services\B2bInvoiceService::class);
        $booking = $application->booking;
        if (! $booking || ! $b2b->agencyOf($booking)) {
            return null;
        }
        $invoice = $b2b->forBooking($booking);
        $isSuperadmin = VisaApplicationService::isAdminSide('edit');

        return [
            'invoice' => $invoice ? $b2b->summary($invoice, $this->invoiceService) : null,
            // The superadmin's price, to generate it (the agency doesn't see it until then)
            'quote' => ! $invoice && $isSuperadmin ? $b2b->quote($booking) : null,
            'can_generate' => $isSuperadmin && ! $invoice,
            'can_pay' => $isSuperadmin,
        ];
    }

    /** B2B Invoice: the superadmin bills the agency for this application's booking (its own price). */
    public function generateB2bInvoice(string $uid)
    {
        abort_unless(VisaApplicationService::isAdminSide('edit'), 403);
        $application = $this->applicationService->findViewable($uid);
        $invoice = app(\App\Services\B2bInvoiceService::class)->generate($application->booking);

        return back()->with('success', "B2B invoice {$invoice->invoice_number} generated for the agency.");
    }

    /** Final Document: the superadmin removes one (and its copy in the client's Documents). */
    public function deleteFinalDocument(string $uid, int $document)
    {
        abort_unless(VisaApplicationService::isAdminSide('edit'), 403);
        app(\App\Services\ApplicationFinalDocumentService::class)->delete($this->applicationService->findViewable($uid), $document);

        return back()->with('success', 'Final document removed.');
    }

    /** Opens / downloads a final document (the superadmin and the agency). */
    public function finalDocumentFile(string $uid, int $document)
    {
        $service = app(\App\Services\ApplicationFinalDocumentService::class);
        $file = $service->find($this->applicationService->findViewable($uid), $document);

        return \Illuminate\Support\Facades\Storage::disk($service->disk())->response($file->file_path, $file->file_name);
    }

    /** "Fill Application" file field: stores the file privately and returns the field's answer (JSON). */
    public function uploadFormFile(Request $request, string $uid)
    {
        $application = $this->applicationService->findViewable($uid);
        $request->validate([
            'file' => 'required|file|max:10240|mimes:pdf,jpg,jpeg,png,webp,doc,docx',
        ], [
            'file.max' => 'The file may not be larger than 10 MB.',
            'file.mimes' => 'Upload a PDF, image (JPG, PNG, WEBP) or Word document.',
        ]);

        return response()->json(['value' => $this->formService->storeFile($application, $request->file('file'))]);
    }

    /** Opens a file uploaded to this application's form. */
    public function downloadFormFile(Request $request, string $uid)
    {
        $application = $this->applicationService->findViewable($uid);
        $path = (string) $request->query('path', '');
        abort_unless($this->formService->ownsFile($application, $path), 404);

        $name = (string) $request->query('name', basename($path));

        return \Illuminate\Support\Facades\Storage::disk('local')->response($path, basename($name));
    }

    /** "Fill Application": save as a draft, or submit (required fields checked). */
    public function saveApplicationForm(Request $request, string $uid)
    {
        $application = $this->applicationService->findViewable($uid);

        $validated = $request->validate([
            'answers' => 'present|array',
            // Up to 20 000 for the children list; the service trims ordinary answers to 5 000
            'answers.*' => 'nullable|string|max:20000',
            'submit' => 'boolean',
            // Saved while moving between steps: no "saved" message
            'quiet' => 'boolean',
        ]);

        $submit = (bool) ($validated['submit'] ?? false);
        $actor = \Illuminate\Support\Facades\Auth::guard('agency')->user() ?? \Illuminate\Support\Facades\Auth::guard('web')->user();
        $this->applicationService->saveForm($application, $validated['answers'], $submit, $actor);

        if (! empty($validated['quiet'])) {
            return back();
        }

        return back()->with('success', $submit ? 'Application form submitted.' : 'Application form saved as a draft.');
    }

    public function show(string $uid)
    {
        $booking = $this->owned()
            ->with(['client:id,uid,name,email,phone', 'applications', 'signature'])
            ->where('uid', $uid)
            ->firstOrFail();

        $signature = $booking->signature;
        $booking->unsetRelation('signature');

        return Inertia::render('Admin/ServiceBookings/Show', [
            'booking' => $booking,
            // The "Doc Sign" request, once generated: its status and link
            'docSign' => $signature ? [
                'status' => $signature->isExpired() ? 'expired' : $signature->status,
                'url' => $this->signService->url($signature),
                'signer_name' => $signature->signer_name,
                'signer_email' => $signature->signer_email,
                'email_sent_at' => $signature->email_sent_at?->toIso8601String(),
                'expires_at' => $signature->expires_at?->toIso8601String(),
                'signed_at' => $signature->signed_at?->toIso8601String(),
                'invoice_url' => route('documents.invoice', $signature->signing_token),
            ] : null,
        ]);
    }

    /** The booking's invoice (printable), before or after it's signed. */
    public function invoice(string $uid)
    {
        $booking = $this->owned()->where('uid', $uid)->first();
        // An agency also opens the B2B invoices the superadmin billed it (view only)
        if (! $booking) {
            $owner = app(\App\Services\ContactInfoService::class)->currentOwner();
            $booking = $owner instanceof \App\Models\Agency
                ? \App\Models\ServiceBooking::where('uid', $uid)->where('details->b2b->agency_id', $owner->id)->first()
                : null;
        }
        abort_unless($booking, 404);

        return view('documents.invoice', $this->signService->invoiceData($booking));
    }

    /** "Generate Doc Sign": creates the signing request and emails the link to the client. */
    public function generateDocSign(string $uid)
    {
        $booking = $this->owned()->where('uid', $uid)->firstOrFail();
        $signature = $this->signService->generate($booking);

        return back()->with('success', $signature->signer_email
            ? "Signing link sent to {$signature->signer_email}."
            : 'Signing link created. There is no email address to send it to, so copy the URL and share it.');
    }

    /** "Regenerate": the link expired — a new link and deadline, emailed to the client. */
    public function regenerateDocSign(string $uid)
    {
        $booking = $this->owned()->with('signature')->where('uid', $uid)->firstOrFail();
        abort_unless($booking->signature, 404);

        $signature = $this->signService->regenerate($booking->signature);

        return back()->with('success', $signature->signer_email
            ? "A new signing link was sent to {$signature->signer_email}."
            : 'A new signing link was created. There is no email address, so copy the URL and share it.');
    }

    /** "Resend Email": the same link again, with a fresh deadline. */
    public function resendDocSign(string $uid)
    {
        $booking = $this->owned()->with('signature')->where('uid', $uid)->firstOrFail();
        abort_unless($booking->signature, 404);

        $signature = $this->signService->resend($booking->signature);

        return back()->with('success', $signature->signer_email
            ? "Signing link sent again to {$signature->signer_email}."
            : 'The deadline has been renewed. There is no email address, so copy the URL and share it.');
    }

    /**
     * "Edit": the visa steps again from the first one (choosing countries),
     * filled in from this booking. Saving updates the same booking.
     */
    public function edit(Request $request, string $uid)
    {
        $booking = $this->owned()->where('uid', $uid)->firstOrFail();
        abort_unless($booking->service === 'visa', 404);
        // A B2B invoice (superadmin → agency) is locked
        abort_if(\App\Services\B2bInvoiceService::isB2b($booking), 403, "A B2B invoice can't be edited or amended.");

        // Every way in sets the mode afresh: an Amendment only when asked for (?mode=amend), else an Edit
        $this->invoiceService->rememberChangeMode($uid, $request->query('mode') === 'amend' ? 'amend' : 'edit');

        return redirect()->route('admin.visa-search', $this->requirementsService->editStartParams($booking));
    }

    public function update(Request $request, string $uid)
    {
        $booking = $this->owned()->with('applications')->where('uid', $uid)->firstOrFail();
        abort_unless($booking->service === 'visa', 404);
        abort_if(\App\Services\B2bInvoiceService::isB2b($booking), 403, "A B2B invoice can't be edited or amended.");

        // Edit (anything) or Amendment (only the date, country and visa: the client and applicants stay)
        $mode = $this->invoiceService->pullChangeMode($uid);
        if ($mode === 'amend') {
            $this->requirementsService->lockClientAndApplicants($request, $booking);
        }

        // Before the edit: what the invoice said, and what saving must not lose
        $before = $this->invoiceService->snapshot($booking);
        $kept = array_intersect_key($booking->details ?? [], array_flip(\App\Services\InvoiceService::KEPT_ON_EDIT));

        $booking = $this->requirementsService->storeApplication($request, $booking, $mode === 'amend');

        // After: keep the payments / confirmation / history, and record it as an Edit or an Amendment
        $this->invoiceService->recordChange($booking->fresh('applications'), $before, $kept, $mode);

        // Opened from the Edit of a Create Invoice invoice ("Edit Visa"): back to that form
        if (app(\App\Services\ManualInvoiceService::class)->returnFromVisaEdit($booking)) {
            return redirect()->route('admin.invoices.create', ['resume' => 1])
                ->with('success', "Visa {$booking->fresh()->invoice_number} updated. Click Save Changes to update the invoice.");
        }

        return redirect()->route('admin.service-bookings.show', $booking->uid)
            ->with('success', $mode === 'amend' ? "Invoice {$booking->fresh()->invoice_number} amended." : "Booking {$booking->fresh()->invoice_number} updated.");
    }

    /**
     * Adds or edits the invoice remark. Only basic formatting is kept, and
     * the visible text may be at most 500 characters. Empty text clears it.
     */
    public function updateRemark(Request $request, string $uid)
    {
        $booking = $this->owned()->where('uid', $uid)->firstOrFail();
        $request->validate(['invoice_remark' => 'nullable|string|max:20000']);

        $html = $this->cleanRemark((string) $request->input('invoice_remark', ''));
        $text = trim(html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8'));

        if (mb_strlen($text) > ServiceBooking::REMARK_MAX_CHARS) {
            return back()->withErrors(['invoice_remark' => 'The remark can be at most ' . ServiceBooking::REMARK_MAX_CHARS . ' characters.']);
        }

        $booking->update(['invoice_remark' => $text === '' ? null : $html]);

        return back()->with('success', $text === '' ? 'Invoice remark removed.' : 'Invoice remark saved.');
    }

    /** Tags the remark editor produces; everything else is unwrapped to its text. */
    private const REMARK_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ol', 'ul', 'li', 'a'];

    /**
     * The remark is shown as HTML, so it is rebuilt from an allow-list: other
     * tags are replaced by their text, and every attribute is dropped except
     * a link's href, which must be http(s) or mailto.
     */
    private function cleanRemark(string $html): string
    {
        if (trim(strip_tags($html)) === '') {
            return '';
        }

        $doc = new \DOMDocument();
        libxml_use_internal_errors(true);
        $doc->loadHTML('<?xml encoding="utf-8"?><div id="remark">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        libxml_clear_errors();

        $root = $doc->getElementById('remark');
        $this->cleanNode($root);

        $out = '';
        foreach ($root->childNodes as $child) {
            $out .= $doc->saveHTML($child);
        }

        // The editor saves every space as &nbsp;, which would stop the text wrapping
        return trim(str_replace(['&nbsp;', "\u{00A0}"], ' ', $out));
    }

    private function cleanNode(\DOMNode $node): void
    {
        foreach (iterator_to_array($node->childNodes) as $child) {
            if ($child instanceof \DOMComment) {
                $node->removeChild($child);
                continue;
            }
            if (! $child instanceof \DOMElement) {
                continue;
            }

            $tag = strtolower($child->tagName);
            if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed'], true)) {
                $node->removeChild($child);
                continue;
            }

            $this->cleanNode($child);

            // Pasted headings and blocks become paragraphs, so their text stays on its own line
            if (in_array($tag, ['div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre'], true)) {
                $paragraph = $child->ownerDocument->createElement('p');
                while ($child->firstChild) {
                    $paragraph->appendChild($child->firstChild);
                }
                $node->replaceChild($paragraph, $child);
                continue;
            }

            if (! in_array($tag, self::REMARK_TAGS, true)) {
                // Keep what's inside, drop the tag itself
                while ($child->firstChild) {
                    $node->insertBefore($child->firstChild, $child);
                }
                $node->removeChild($child);
                continue;
            }

            $href = $tag === 'a' ? trim($child->getAttribute('href')) : '';
            // The editor marks bullet vs numbered items with data-list on <li>
            $listType = $tag === 'li' ? $child->getAttribute('data-list') : '';
            foreach (iterator_to_array($child->attributes) as $attribute) {
                $child->removeAttribute($attribute->name);
            }
            if (in_array($listType, ['bullet', 'ordered'], true)) {
                $child->setAttribute('data-list', $listType);
            }
            if ($tag === 'a') {
                if (preg_match('#^(https?://|mailto:)#i', $href)) {
                    $child->setAttribute('href', $href);
                    $child->setAttribute('target', '_blank');
                    $child->setAttribute('rel', 'noopener noreferrer');
                }
            }
        }
    }

    private function owned()
    {
        $owner = $this->contactInfoService->currentOwner();

        return ServiceBooking::where('owner_type', $owner ? get_class($owner) : null)
            ->where('owner_id', $owner?->id);
    }
}
