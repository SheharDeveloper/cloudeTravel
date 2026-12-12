<?php

namespace App\Services;

use App\Models\PdfForm;
use App\Models\Visa;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Forms: PDF forms uploaded on the superadmin side and assigned to visas.
 * Who may do what comes from the "form.*" permissions (the superadmin always may).
 */
class PdfFormService
{
    private const DISK = 'local';

    public const ACTIONS = ['view', 'create', 'edit', 'delete'];

    /** Date styles a box can print a date in (as in resources/js/lib/pdfFormFill.ts). */
    public const DATE_FORMATS = [
        '', 'DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'DD MMM YYYY', 'DD-MMM-YYYY', 'DD/MMM/YYYY',
        'DD MMMM YYYY', 'MMMM DD, YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD',
    ];

    /** May the signed-in superadmin-side user do this (view / create / edit / delete)? */
    public function can(string $action): bool
    {
        if (Auth::guard('agency')->check()) {
            return false;
        }
        $user = Auth::guard('web')->user();

        return $user && ($user->hasRole('superadmin') || $user->can("form.{$action}"));
    }

    public function authorize(string $action): void
    {
        abort_unless($this->can($action), 403, 'You do not have permission for Forms.');
    }

    /** action => allowed, for the page. */
    public function abilities(): array
    {
        return collect(self::ACTIONS)->mapWithKeys(fn ($a) => [$a => $this->can($a)])->all();
    }

    public function list(): array
    {
        return PdfForm::withCount('visas')->with('visas:id,uid,name,title')->latest()->get()
            ->map(fn (PdfForm $f) => $this->payload($f) + [
                'visas' => $f->visas->map(fn ($v) => ['uid' => $v->uid, 'name' => $v->name ?: $v->title])->all(),
            ])
            ->all();
    }

    public function payload(PdfForm $form): array
    {
        return [
            'uid' => $form->uid,
            'name' => $form->name,
            'description' => $form->description,
            'file_name' => $form->file_name,
            'file_size' => $form->file_size,
            'status' => $form->status,
            // Set up fields: how many values change for a client (null = not set up)
            'fields_set' => empty($form->fields) ? null : collect($form->fields)->where('mode', '!=', 'keep')->count(),
            'visas_count' => $form->visas_count ?? $form->visas()->count(),
            'created_at' => $form->created_at?->toIso8601String(),
        ];
    }

    public function create(array $data, UploadedFile $file): PdfForm
    {
        $actor = Auth::guard('web')->user();

        return PdfForm::create([
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'status' => true,
            'uploaded_by_type' => $actor ? get_class($actor) : null,
            'uploaded_by_id' => $actor?->id,
        ] + $this->storeFile($file));
    }

    /** Rename / describe, and optionally replace the PDF. */
    public function update(PdfForm $form, array $data, ?UploadedFile $file): PdfForm
    {
        $attributes = ['name' => $data['name'], 'description' => $data['description'] ?? null];
        if ($file) {
            $old = $form->file_path;
            // A new PDF: the old field positions no longer apply, so set it up again
            $attributes += $this->storeFile($file) + ['fields' => null, 'fields_saved_at' => null];
        }
        $form->update($attributes);
        if (! empty($old)) {
            Storage::disk(self::DISK)->delete($old);
        }

        return $form;
    }

    public function delete(PdfForm $form): void
    {
        $path = $form->file_path;
        $form->delete(); // its visa assignments go with it
        Storage::disk(self::DISK)->delete($path);
    }

    public function disk(): string
    {
        return self::DISK;
    }

    // ---------- Visa → Assign Form ----------

    /** Every form, with whether it's assigned to this visa (assigned first, in their order). */
    public function forVisa(Visa $visa): array
    {
        $assigned = $visa->pdfForms()->pluck('pdf_forms.id')->flip();

        return PdfForm::where('status', true)->orderBy('name')->get()
            ->map(fn (PdfForm $f) => [
                'uid' => $f->uid,
                'name' => $f->name,
                'description' => $f->description,
                'file_name' => $f->file_name,
                'file_size' => $f->file_size,
                'assigned' => $assigned->has($f->id),
                'order' => $assigned->get($f->id),
            ])
            ->sortBy(fn ($f) => [$f['assigned'] ? 0 : 1, $f['order'] ?? 0, $f['name']])
            ->values()
            ->map(fn ($f) => collect($f)->except('order')->all())
            ->all();
    }

    /**
     * The forms assigned to a visa, in their order (a visa application's "Form"
     * tab), with what was typed on this application's copy of each (Edit).
     */
    public function assignedTo(?Visa $visa, ?\App\Models\BookingApplication $application = null): array
    {
        if (! $visa) {
            return [];
        }
        $edits = $application
            ? \App\Models\PdfFormApplicationValue::where('booking_application_id', $application->id)->pluck('values', 'pdf_form_id')
            : collect();

        return $visa->pdfForms()->where('status', true)->get()
            ->map(fn (PdfForm $f) => [
                // Edit: box id => the text typed for this application (overrides the client data)
                'edits' => (object) collect($edits[$f->id] ?? [])->except('_custom')->all(),
                // Edit → Add text: texts placed anywhere on this application's copy
                'custom' => array_values(($edits[$f->id] ?? [])['_custom'] ?? []),
                'uid' => $f->uid,
                'name' => $f->name,
                'description' => $f->description,
                'file_name' => $f->file_name,
                'file_size' => $f->file_size,
                'updated_at' => $f->updated_at?->toIso8601String(),
                // Set up (fields linked), so it can be filled for a client
                'configured' => ! empty($f->fields),
                'fields' => $f->fields ?? [],
            ])
            ->all();
    }

    // ---------- Forms → Set up fields ----------

    /** Field sources a PDF value can be linked to: every active visa field, by section. */
    public function fieldOptions(): array
    {
        $sections = \App\Models\VisaSection::where('status', true)->pluck('section_name', 'id');

        $options = \App\Models\VisaField::where('status', true)
            ->orderBy('visa_section_id')->orderBy('id')
            ->get(['id', 'visa_section_id', 'field_name', 'slug', 'field_type', 'options'])
            ->filter(fn ($f) => $sections->has($f->visa_section_id))
            ->flatMap(function ($f) use ($sections) {
                $section = $sections[$f->visa_section_id];
                $rows = [['value' => $f->slug, 'label' => $f->field_name, 'group' => $section, 'type' => $f->field_type]];
                // A Yes / No's follow-up fields: "slug.Detail name"
                if ($f->field_type === 'yesno') {
                    foreach (($f->options['fields'] ?? []) as $detail) {
                        $rows[] = ['value' => "{$f->slug}.{$detail['name']}", 'label' => "{$f->field_name} → {$detail['name']}", 'group' => $section, 'type' => $detail['type'] ?? 'text'];
                    }
                }

                return $rows;
            })
            ->values()
            ->all();

        // The applicant's own record
        $applicant = collect([
            'first_name' => 'First name', 'last_name' => 'Last name', 'full_name' => 'Full name',
            'email_address' => 'Email', 'phone_number_mobile' => 'Phone', 'passport_number' => 'Passport number',
            'nationality' => 'Nationality', 'application_number' => 'Application number',
        ])->map(fn ($label, $value) => ['value' => $value, 'label' => $label, 'group' => 'Applicant', 'type' => 'text'])->values()->all();

        return [...$applicant, ...$options];
    }

    /** Saves the set-up fields (positions found on the PDF + what each becomes). */
    public function saveFields(PdfForm $form, array $fields): PdfForm
    {
        $clean = collect($fields)->map(fn ($f) => [
            'id' => (int) $f['id'],
            'page' => (int) $f['page'],
            'x' => round((float) $f['x'], 2),
            'y' => round((float) $f['y'], 2),
            'w' => round((float) $f['w'], 2),
            'h' => round((float) $f['h'], 2),
            'size' => round((float) $f['size'], 2),
            'text' => mb_substr((string) ($f['text'] ?? ''), 0, 500),
            'label' => mb_substr(trim((string) ($f['label'] ?? '')), 0, 150),
            // keep | blank | field | text | tick (an "X" when the client detail equals "fixed") | image (an uploaded photo)
            'mode' => in_array($f['mode'] ?? 'keep', ['keep', 'blank', 'field', 'text', 'tick', 'image'], true) ? $f['mode'] : 'keep',
            'source' => in_array($f['mode'] ?? '', ['field', 'tick', 'image'], true) ? mb_substr((string) ($f['source'] ?? ''), 0, 191) : null,
            'fixed' => in_array($f['mode'] ?? '', ['text', 'tick'], true) ? mb_substr((string) ($f['fixed'] ?? ''), 0, 500) : null,
            // Placed by hand on a blank form (covers nothing)
            'placed' => (bool) ($f['placed'] ?? false),
            // Dates: how to write them; text case
            'format' => in_array($f['format'] ?? '', self::DATE_FORMATS, true) ? ($f['format'] ?? '') : '',
            'upper' => (bool) ($f['upper'] ?? false),
            // Text style: font family, bold, italic
            'font' => in_array($f['font'] ?? 'helvetica', ['helvetica', 'times', 'courier'], true) ? ($f['font'] ?? 'helvetica') : 'helvetica',
            'bold' => (bool) ($f['bold'] ?? false),
            'italic' => (bool) ($f['italic'] ?? false),
        ])->values()->all();

        $form->update(['fields' => $clean, 'fields_saved_at' => now()]);

        return $form;
    }

    /**
     * Form tab → Edit → Save: what was typed on this application's copy of the
     * form (box id => text). Only that PDF changes; the application's answers
     * don't. An empty set removes the edits (back to the client data).
     *
     * @param  array<int|string, string|null>  $values
     */
    public function saveEdits(\App\Models\BookingApplication $application, PdfForm $form, array $values, array $custom = []): array
    {
        $boxes = collect($form->fields ?? [])->pluck('id')->map(fn ($id) => (string) $id)->flip();
        $clean = collect($values)
            ->filter(fn ($v, $id) => $boxes->has((string) $id) && $v !== null)
            ->map(fn ($v) => mb_substr((string) $v, 0, 500))
            ->all();

        // Texts added anywhere on the page (Add text); empty ones are dropped
        $texts = collect($custom)
            ->filter(fn ($t) => trim((string) ($t['text'] ?? '')) !== '')
            ->map(fn ($t) => [
                'id' => mb_substr((string) ($t['id'] ?? uniqid('c')), 0, 30),
                'page' => max(1, (int) $t['page']),
                'x' => round((float) $t['x'], 2),
                'y' => round((float) $t['y'], 2),
                'size' => min(max((float) ($t['size'] ?? 10), 5), 30),
                'text' => mb_substr((string) $t['text'], 0, 500),
                // Its text style
                'font' => in_array($t['font'] ?? 'helvetica', ['helvetica', 'times', 'courier'], true) ? ($t['font'] ?? 'helvetica') : 'helvetica',
                'bold' => (bool) ($t['bold'] ?? false),
                'italic' => (bool) ($t['italic'] ?? false),
            ])
            ->values()
            ->all();

        $match = ['booking_application_id' => $application->id, 'pdf_form_id' => $form->id];
        if (! $clean && ! $texts) {
            \App\Models\PdfFormApplicationValue::where($match)->delete();

            return ['edits' => [], 'custom' => []];
        }
        $actor = Auth::guard('agency')->user() ?? Auth::guard('web')->user();
        \App\Models\PdfFormApplicationValue::updateOrCreate($match, [
            'values' => $clean + ($texts ? ['_custom' => $texts] : []),
            'updated_by_type' => $actor ? get_class($actor) : null,
            'updated_by_id' => $actor?->id,
        ]);

        return ['edits' => $clean, 'custom' => $texts];
    }

    /** Replaces the visa's forms with these (form uids, in order). */
    public function assignToVisa(Visa $visa, array $formUids): void
    {
        $ids = PdfForm::whereIn('uid', $formUids)->pluck('id', 'uid');
        DB::transaction(function () use ($visa, $formUids, $ids) {
            $sync = [];
            foreach (array_values($formUids) as $order => $uid) {
                if ($ids->has($uid)) {
                    $sync[$ids[$uid]] = ['sort_order' => $order];
                }
            }
            $visa->pdfForms()->sync($sync);
        });
    }

    private function storeFile(UploadedFile $file): array
    {
        return [
            'file_path' => $file->store('pdf-forms', self::DISK),
            'file_name' => mb_substr($file->getClientOriginalName(), 0, 255),
            'file_size' => $file->getSize(),
        ];
    }
}
