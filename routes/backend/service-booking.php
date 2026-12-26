<?php

use App\Http\Controllers\Admin\ApplicationDocumentController;
use App\Http\Controllers\Admin\ServiceBookingController;
use Illuminate\Support\Facades\Route;

// Finance & Accounting (superadmin): every invoice across CloudTravel and the agencies, totals, agency-wise figures
Route::get('finance', [\App\Http\Controllers\Admin\FinanceController::class, 'index'])->name('admin.finance.index');
Route::get('finance/export', [\App\Http\Controllers\Admin\FinanceController::class, 'export'])->name('admin.finance.export');
Route::get('finance/invoices/{uid}', [\App\Http\Controllers\Admin\FinanceController::class, 'invoice'])->name('admin.finance.invoice');
Route::get('finance/passbook/export', [\App\Http\Controllers\Admin\FinanceController::class, 'exportPassbook'])->name('admin.finance.passbook.export');
Route::post('finance/entries', [\App\Http\Controllers\Admin\FinanceController::class, 'storeEntry'])->name('admin.finance.entries.store');
Route::delete('finance/entries/{uid}', [\App\Http\Controllers\Admin\FinanceController::class, 'destroyEntry'])->name('admin.finance.entries.destroy');

// Invoices: one per booking, from the agency (or superadmin) to its client
Route::get('invoices', [\App\Http\Controllers\Admin\InvoiceController::class, 'index'])->name('admin.invoices.index');
Route::get('invoices/refunded', [\App\Http\Controllers\Admin\InvoiceController::class, 'refunded'])->name('admin.invoices.refunded');
// B2B Invoices: the superadmin's trade invoices to agencies only
Route::get('invoices/b2b', [\App\Http\Controllers\Admin\InvoiceController::class, 'b2b'])->name('admin.invoices.b2b');
// Create Invoice: the receiver and its service lines (a Visa line is booked through the visa steps)
Route::get('invoices/create', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'create'])->name('admin.invoices.create');
Route::post('invoices/create', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'store'])->name('admin.invoices.store');
Route::post('invoices/create/visa', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'startVisa'])->name('admin.invoices.create.visa');
Route::post('invoices/create/visa/edit', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'editVisa'])->name('admin.invoices.create.visa.edit');
Route::get('invoices/create/currency', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'currency'])->name('admin.invoices.create.currency');
Route::get('invoices/create/back', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'cancelVisa'])->name('admin.invoices.create.back');
// Edit (anything) / Amendment (names only) of a Create Invoice invoice: the same form, filled
Route::get('invoices/{uid}/manual/{mode}', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'edit'])->whereIn('mode', ['edit', 'amend'])->name('admin.invoices.manual.edit');
Route::put('invoices/{uid}/manual', [\App\Http\Controllers\Admin\ManualInvoiceController::class, 'update'])->name('admin.invoices.manual.update');
Route::get('invoices/export/{format}', [\App\Http\Controllers\Admin\InvoiceController::class, 'export'])->whereIn('format', ['xlsx', 'csv'])->name('admin.invoices.export');
Route::get('invoices/{uid}', [\App\Http\Controllers\Admin\InvoiceController::class, 'show'])->name('admin.invoices.show');
Route::get('invoices/{uid}/{mode}', [\App\Http\Controllers\Admin\InvoiceController::class, 'change'])->whereIn('mode', ['edit', 'amend'])->name('admin.invoices.change');
Route::post('invoices/{uid}/refund-display', [\App\Http\Controllers\Admin\InvoiceController::class, 'refundDisplay'])->name('admin.invoices.refund-display');
Route::post('invoices/{uid}/refund', [\App\Http\Controllers\Admin\InvoiceController::class, 'refund'])->name('admin.invoices.refund');
Route::post('invoices/{uid}/pay', [\App\Http\Controllers\Admin\InvoiceController::class, 'pay'])->name('admin.invoices.pay');
Route::post('invoices/{uid}/confirm-paper', [\App\Http\Controllers\Admin\InvoiceController::class, 'confirmPaper'])->name('admin.invoices.confirm-paper');

// Bookings made from the admin side (visa, flight…), with invoice numbers
Route::get('service-bookings', [ServiceBookingController::class, 'index'])->name('admin.service-bookings.index');
Route::get('service-bookings/{uid}', [ServiceBookingController::class, 'show'])->name('admin.service-bookings.show');
Route::get('service-bookings/{uid}/invoice', [ServiceBookingController::class, 'invoice'])->name('admin.service-bookings.invoice');
// Conversation on a booking (any service): the agency, the superadmin and the client
Route::get('service-bookings/{uid}/messages', [\App\Http\Controllers\BookingMessageController::class, 'index'])->name('admin.service-bookings.messages');
Route::post('service-bookings/{uid}/messages', [\App\Http\Controllers\BookingMessageController::class, 'store'])->name('admin.service-bookings.messages.store');
Route::post('service-bookings/{uid}/messages/{message}', [\App\Http\Controllers\BookingMessageController::class, 'update'])->whereNumber('message')->name('admin.service-bookings.messages.update');
Route::delete('service-bookings/{uid}/messages/{message}', [\App\Http\Controllers\BookingMessageController::class, 'destroy'])->whereNumber('message')->name('admin.service-bookings.messages.destroy');
Route::get('service-bookings/{uid}/messages/{message}/file', [\App\Http\Controllers\BookingMessageController::class, 'file'])->whereNumber('message')->name('admin.service-bookings.messages.file');
// Superadmin: applications agencies have sent to the admin
Route::get('agency-applications', [ServiceBookingController::class, 'agencyApplications'])->name('admin.agency-applications.index');
Route::get('visa-applications/{uid}', [ServiceBookingController::class, 'showApplication'])->name('admin.visa-applications.show');
Route::put('visa-applications/{uid}/status', [ServiceBookingController::class, 'updateApplicationStatus'])->name('admin.visa-applications.status');
// B2B Invoice: the superadmin bills the agency for the booking (its own price; locked once made)
Route::post('visa-applications/{uid}/b2b-invoice', [ServiceBookingController::class, 'generateB2bInvoice'])->name('admin.visa-applications.b2b-invoice');
// Form tab: the applicant's answers by field slug, to fill an assigned PDF form
Route::get('visa-applications/{uid}/form-values', [ServiceBookingController::class, 'formValues'])->name('admin.visa-applications.form-values');
// Form tab → Edit: what was typed on this application's copy of a PDF form (its answers don't change)
Route::put('visa-applications/{uid}/pdf-forms/{form}/edits', [ServiceBookingController::class, 'savePdfFormEdits'])->name('admin.visa-applications.pdf-form.edits');
Route::get('visa-applications/{uid}/pdf-forms/{form}/edits', [ServiceBookingController::class, 'pdfFormEdits'])->name('admin.visa-applications.pdf-form.edits.show');
// Final Document: uploaded by the superadmin at the "Final Document" status; viewed by the agency too
Route::post('visa-applications/{uid}/final-documents', [ServiceBookingController::class, 'uploadFinalDocuments'])->name('admin.visa-applications.final.upload');
Route::delete('visa-applications/{uid}/final-documents/{document}', [ServiceBookingController::class, 'deleteFinalDocument'])->whereNumber('document')->name('admin.visa-applications.final.delete');
Route::get('visa-applications/{uid}/final-documents/{document}/file', [ServiceBookingController::class, 'finalDocumentFile'])->whereNumber('document')->name('admin.visa-applications.final.file');
Route::post('visa-applications/{uid}/send-to-admin', [ServiceBookingController::class, 'sendToAdmin'])->name('admin.visa-applications.send');
Route::put('visa-applications/{uid}/form', [ServiceBookingController::class, 'saveApplicationForm'])->name('admin.visa-applications.form');
Route::post('visa-applications/{uid}/form/files', [ServiceBookingController::class, 'uploadFormFile'])->name('admin.visa-applications.form.upload');
Route::get('visa-applications/{uid}/form/file', [ServiceBookingController::class, 'downloadFormFile'])->name('admin.visa-applications.form.file');
// Upload Document: the superadmin requests documents, the agency uploads them
Route::put('visa-applications/{uid}/documents', [ApplicationDocumentController::class, 'update'])->name('admin.visa-applications.documents.update');
Route::post('visa-applications/{uid}/documents/{document}/upload', [ApplicationDocumentController::class, 'upload'])->whereNumber('document')->name('admin.visa-applications.documents.upload');
Route::post('visa-applications/{uid}/documents/{document}/review', [ApplicationDocumentController::class, 'review'])->whereNumber('document')->name('admin.visa-applications.documents.review');
Route::delete('visa-applications/{uid}/documents/{document}/file', [ApplicationDocumentController::class, 'removeFile'])->whereNumber('document')->name('admin.visa-applications.documents.remove-file');
Route::get('visa-applications/{uid}/documents/{document}/file', [ApplicationDocumentController::class, 'file'])->whereNumber('document')->name('admin.visa-applications.documents.file');
Route::get('service-bookings/{uid}/edit', [ServiceBookingController::class, 'edit'])->name('admin.service-bookings.edit');
Route::put('service-bookings/{uid}', [ServiceBookingController::class, 'update'])->name('admin.service-bookings.update');
Route::post('service-bookings/{uid}/doc-sign', [ServiceBookingController::class, 'generateDocSign'])->name('admin.service-bookings.doc-sign');
Route::post('service-bookings/{uid}/doc-sign/regenerate', [ServiceBookingController::class, 'regenerateDocSign'])->name('admin.service-bookings.doc-sign.regenerate');
Route::post('service-bookings/{uid}/doc-sign/resend', [ServiceBookingController::class, 'resendDocSign'])->name('admin.service-bookings.doc-sign.resend');
Route::put('service-bookings/{uid}/remark', [ServiceBookingController::class, 'updateRemark'])->name('admin.service-bookings.remark');
