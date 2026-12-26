<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\FinanceEntry;
use App\Services\DocumentSignService;
use App\Services\FinanceService;
use App\Services\InvoiceService;
use App\Services\InvoiceTypeService;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Finance & Accounting ("finance.view"): the signed-in side's own invoices
 * only — the superadmin's (to its clients and its trade invoices to
 * agencies), or the agency's (to its clients).
 */
class FinanceController extends Controller
{
    public function __construct(protected FinanceService $finance, protected InvoiceTypeService $access)
    {
    }

    public function index(Request $request)
    {
        $this->authorizeFinance();
        $filters = $this->filters($request);
        $perPage = in_array((int) $request->query('per_page'), [10, 25, 50, 100], true) ? (int) $request->query('per_page') : 25;

        // Dashboard (default), Invoices, Passbook, Expenses
        $tab = in_array($request->query('tab'), ['invoices', 'passbook', 'expenses'], true) ? $request->query('tab') : 'dashboard';

        return Inertia::render('Admin/Finance/Index', [
            'currencies' => $this->finance->currencies($filters),
            'overview' => $this->finance->overview($filters),
            'profit' => $this->finance->profit($filters),
            'invoices' => $tab === 'invoices' ? $this->finance->invoiceList($filters + ['page' => $request->query('page')], $perPage) : null,
            'passbook' => in_array($tab, ['passbook', 'expenses'], true) ? $this->finance->passbook($filters) : null,
            'dashboard' => $tab === 'dashboard' && $filters['currency'] ? $this->finance->dashboard($filters) : null,
            'filters' => $filters + ['per_page' => $perPage, 'tab' => $tab],
            'paymentStatuses' => FinanceService::PAYMENT_STATUSES,
            'isPlatform' => $this->finance->isPlatform(),
            'canManage' => $this->access->hasPermission('finance.manage'),
            'expenseCategories' => FinanceEntry::EXPENSE_CATEGORIES,
            'incomeCategories' => FinanceEntry::INCOME_CATEGORIES,
            'paymentModes' => InvoiceService::PAYMENT_MODES,
        ]);
    }

    /** Adds an expense / other income to the passbook, or "Deduct embassy fee" for an invoice. */
    public function storeEntry(Request $request)
    {
        $this->authorizeFinance('finance.manage');
        $data = $request->validate([
            'direction' => 'required|in:in,out',
            'category' => ['required', 'string', function ($attr, $value, $fail) use ($request) {
                $list = $request->input('direction') === 'in' ? FinanceEntry::INCOME_CATEGORIES : FinanceEntry::EXPENSE_CATEGORIES;
                if (! isset($list[$value])) {
                    $fail('Choose a category.');
                }
            }],
            'payee' => 'nullable|string|max:120',
            'amount' => 'required|numeric|min:0.01|max:99999999',
            'currency_code' => 'required_without:invoice|nullable|string|size:3',
            'entry_date' => 'required|date_format:Y-m-d',
            'payment_mode' => 'nullable|in:' . implode(',', array_keys(InvoiceService::PAYMENT_MODES)),
            'reference' => 'nullable|string|max:120',
            'note' => 'nullable|string|max:500',
            'invoice' => 'nullable|string|max:64',
        ]);

        $this->finance->addEntry($data);

        return back()->with('success', $data['direction'] === 'in' ? 'Income added to the passbook.' : 'Expense added to the passbook.');
    }

    public function destroyEntry(string $uid)
    {
        $this->authorizeFinance('finance.manage');
        $this->finance->deleteEntry($uid);

        return back()->with('success', 'Entry deleted.');
    }

    /** The passbook as CSV. */
    public function exportPassbook(Request $request)
    {
        $this->authorizeFinance();
        $filters = $this->filters($request);
        $book = $this->finance->passbook($filters);

        return response()->streamDownload(function () use ($book) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Date', 'Particulars', 'Paid To / Received From', 'Details', 'Invoice', 'Money In', 'Money Out', 'Balance']);
            fputcsv($out, ['', 'Opening balance', '', '', '', '', '', $book['opening']]);
            foreach ($book['rows'] as $r) {
                fputcsv($out, [$r['date'], $r['title'], $r['payee'], $r['detail'], $r['invoice_number'], $r['in'] ?: '', $r['out'] ?: '', $r['balance']]);
            }
            fputcsv($out, ['', 'Closing balance', '', '', '', $book['total_in'], $book['total_out'], $book['closing']]);
            fclose($out);
        }, 'passbook-' . $filters['currency'] . '-' . now()->format('Y-m-d') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** The filtered invoice list as CSV (opens in Excel). */
    public function export(Request $request)
    {
        $this->authorizeFinance();
        $filters = $this->filters($request);
        abort_unless($filters['currency'], 404);
        $rows = $this->finance->exportRows($filters);

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // so Excel reads £ / ₹ correctly
            fputcsv($out, ['Invoice No', 'Invoice Date', 'Type', 'Billed To', 'Reference', 'Service', 'Total', 'Received', 'Discount', 'Outstanding', 'Refunded', 'Payment Status']);
            foreach ($rows as $r) {
                fputcsv($out, [
                    $r['invoice_number'],
                    $r['invoice_date'] ? substr($r['invoice_date'], 0, 10) : '',
                    $r['type'] === 'trade' ? 'Trade (B2B)' : 'Client',
                    $r['billed_to'],
                    $r['billed_to_ref'],
                    $r['service_name'],
                    $r['total'], $r['paid'], $r['discount_given'], $r['outstanding'], $r['refunded'],
                    $r['void'] ? ucfirst($r['booking_status']) : (FinanceService::PAYMENT_STATUSES[$r['payment_status']] ?? $r['payment_status']),
                ]);
            }
            fclose($out);
        }, 'finance-invoices-' . $filters['currency'] . '-' . now()->format('Y-m-d') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** One of this side's own invoices, read only. */
    public function invoice(string $uid, DocumentSignService $signService)
    {
        $this->authorizeFinance();

        return view('documents.invoice', $signService->invoiceData($this->finance->find($uid)));
    }

    private function filters(Request $request): array
    {
        $date = fn ($v) => is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
        $filters = [
            'start' => $date($request->query('start')),
            'end' => $date($request->query('end')),
            'search' => mb_substr(trim((string) $request->query('search', '')), 0, 100),
            'billed_to' => (string) $request->query('billed_to', ''),
            'payment_status' => (string) $request->query('payment_status', ''),
        ];

        // The chosen currency, else the most used one in the period
        $codes = array_column($this->finance->currencies($filters), 'code');
        $filters['currency'] = in_array($request->query('currency'), $codes, true) ? $request->query('currency') : ($codes[0] ?? null);

        return $filters;
    }

    /** The superadmin, an agency with "finance.view", or staff whose role has it. */
    private function authorizeFinance(string $permission = 'finance.view'): void
    {
        abort_unless($this->access->hasPermission('finance.view') && $this->access->hasPermission($permission), 403);
    }
}
