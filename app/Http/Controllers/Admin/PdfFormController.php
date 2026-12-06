<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PdfForm;
use App\Models\Visa;
use App\Services\PdfFormService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

/** Forms: upload PDF forms (superadmin side, "form.*" permissions) and assign them to visas. */
class PdfFormController extends Controller
{
    public function __construct(protected PdfFormService $forms)
    {
    }

    public function index()
    {
        $this->forms->authorize('view');

        return Inertia::render('Admin/PdfForms/Index', [
            'forms' => $this->forms->list(),
            'can' => $this->forms->abilities(),
        ]);
    }

    public function store(Request $request)
    {
        $this->forms->authorize('create');
        $data = $request->validate($this->rules(fileRequired: true), $this->messages());
        $this->forms->create($data, $request->file('file'));

        return back()->with('success', 'Form uploaded.');
    }

    public function update(Request $request, PdfForm $pdfForm)
    {
        $this->forms->authorize('edit');
        $data = $request->validate($this->rules(fileRequired: false), $this->messages());
        $this->forms->update($pdfForm, $data, $request->file('file'));

        return back()->with('success', 'Form updated.');
    }

    public function destroy(PdfForm $pdfForm)
    {
        $this->forms->authorize('delete');
        $this->forms->delete($pdfForm);

        return back()->with('success', 'Form deleted.');
    }

    /** Opens the PDF (view / download). */
    public function file(PdfForm $pdfForm)
    {
        $this->forms->authorize('view');
        abort_unless(Storage::disk($this->forms->disk())->exists($pdfForm->file_path), 404);

        return Storage::disk($this->forms->disk())->response($pdfForm->file_path, $pdfForm->file_name, [
            'Content-Type' => 'application/pdf',
        ]);
    }

    /** Forms → Set up fields: link each filled-in value on the PDF to what replaces it. */
    public function setup(PdfForm $pdfForm)
    {
        $this->forms->authorize('edit');

        return Inertia::render('Admin/PdfForms/Setup', [
            'form' => $this->forms->payload($pdfForm) + [
                'fields' => $pdfForm->fields ?? [],
                'fields_saved_at' => $pdfForm->fields_saved_at?->toIso8601String(),
            ],
            'options' => $this->forms->fieldOptions(),
        ]);
    }

    public function saveFields(Request $request, PdfForm $pdfForm)
    {
        $this->forms->authorize('edit');
        $data = $request->validate([
            'fields' => 'present|array|max:2000',
            'fields.*.id' => 'required|integer',
            'fields.*.page' => 'required|integer|min:1',
            'fields.*.x' => 'required|numeric',
            'fields.*.y' => 'required|numeric',
            'fields.*.w' => 'required|numeric|min:0',
            'fields.*.h' => 'required|numeric|min:0',
            'fields.*.size' => 'required|numeric|min:0',
            'fields.*.text' => 'nullable|string|max:500',
            'fields.*.label' => 'nullable|string|max:150',
            'fields.*.mode' => 'required|in:keep,blank,field,text,tick,image',
            'fields.*.placed' => 'nullable|boolean',
            'fields.*.source' => 'nullable|string|max:191',
            'fields.*.fixed' => 'nullable|string|max:500',
            'fields.*.format' => 'nullable|string|max:20',
            'fields.*.upper' => 'nullable|boolean',
            'fields.*.font' => 'nullable|in:helvetica,times,courier',
            'fields.*.bold' => 'nullable|boolean',
            'fields.*.italic' => 'nullable|boolean',
        ]);
        $this->forms->saveFields($pdfForm, $data['fields']);

        return back()->with('success', 'Form fields saved.');
    }

    /** Visa → Assign Form: save which forms the visa has (in order). */
    public function assignToVisa(Request $request, Visa $visa)
    {
        $this->forms->authorize('edit');
        $data = $request->validate([
            'forms' => 'present|array',
            'forms.*' => 'string|exists:pdf_forms,uid',
        ]);
        $this->forms->assignToVisa($visa, $data['forms']);

        return back()->with('success', 'Forms assigned to this visa.');
    }

    private function rules(bool $fileRequired): array
    {
        return [
            'name' => 'required|string|max:150',
            'description' => 'nullable|string|max:1000',
            'file' => ($fileRequired ? 'required' : 'nullable') . '|file|mimes:pdf|max:20480',
        ];
    }

    private function messages(): array
    {
        return [
            'name.required' => 'Enter the form name.',
            'file.required' => 'Choose the PDF to upload.',
            'file.mimes' => 'Upload a PDF file.',
            'file.max' => 'The PDF may be up to 20 MB.',
        ];
    }
}
