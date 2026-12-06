<?php

use App\Http\Controllers\Admin\PdfFormController;
use Illuminate\Support\Facades\Route;

// Forms: PDF forms uploaded on the superadmin side ("form.*" permissions)
Route::get('pdf-forms', [PdfFormController::class, 'index'])->name('admin.pdf-forms.index');
Route::post('pdf-forms', [PdfFormController::class, 'store'])->name('admin.pdf-forms.store');
// POST (not PUT): a replaced PDF is sent as multipart form data
Route::post('pdf-forms/{pdfForm}', [PdfFormController::class, 'update'])->name('admin.pdf-forms.update');
Route::delete('pdf-forms/{pdfForm}', [PdfFormController::class, 'destroy'])->name('admin.pdf-forms.destroy');
Route::get('pdf-forms/{pdfForm}/file', [PdfFormController::class, 'file'])->name('admin.pdf-forms.file');
// Set up fields: which value on the PDF becomes which client detail
Route::get('pdf-forms/{pdfForm}/setup', [PdfFormController::class, 'setup'])->name('admin.pdf-forms.setup');
Route::put('pdf-forms/{pdfForm}/fields', [PdfFormController::class, 'saveFields'])->name('admin.pdf-forms.fields');

// Visa → Assign Form
Route::put('visa-services/{visa}/pdf-forms', [PdfFormController::class, 'assignToVisa'])->name('admin.visa-services.pdf-forms');
