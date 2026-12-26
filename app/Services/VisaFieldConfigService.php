<?php

namespace App\Services;

use App\Models\ApplicationFormAnswer;
use App\Models\Visa;
use App\Models\VisaField;
use App\Models\VisaFieldAssignment;
use App\Models\VisaSection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class VisaFieldConfigService
{
    /**
     * Every global section and field, merged with this visa's assignments.
     * Enabled sections/fields come first in their saved order; everything
     * not assigned stays listed (unchecked) so it can still be selected.
     * A field moved to another section for this visa is listed there.
     */
    public function configuration(Visa $visa): array
    {
        $sectionAssignments = $visa->sectionAssignments()->get()->keyBy('visa_section_id');
        $fieldAssignments = $visa->fieldAssignments()->get()->keyBy('visa_field_id');

        $sections = VisaSection::where('status', true)->orderBy('id')->get();
        $fields = VisaField::where('status', true)->orderBy('id')->get();
        $usage = $this->usage();

        // Each field under the section it's shown in for this visa
        $bySection = $fields->groupBy(fn (VisaField $field) => $fieldAssignments->get($field->id)?->visa_section_id ?? $field->visa_section_id);

        return $sections
            ->map(function (VisaSection $section) use ($sectionAssignments, $fieldAssignments, $bySection, $usage) {
                $assignment = $sectionAssignments->get($section->id);

                $sectionFields = collect($bySection->get($section->id, []))->map(function (VisaField $field) use ($fieldAssignments, $usage) {
                    $fieldAssignment = $fieldAssignments->get($field->id);

                    return [
                        'id' => $field->id,
                        'field_name' => $field->field_name,
                        'field_type' => $field->field_type ?: 'text',
                        'options' => $this->choicesOf($field),
                        'follow_up' => $this->followUpOf($field),
                        'declaration' => $this->declarationOf($field),
                        // The section the field belongs to, before any move for this visa
                        'home_section_id' => $field->visa_section_id,
                        // Created by hand: can be deleted; used_by = visas that have it on
                        'is_custom' => (bool) $field->is_custom,
                        'used_by' => (int) ($usage[$field->id] ?? 0),
                        'enabled' => (bool) $fieldAssignment?->is_enabled,
                        'required' => (bool) $fieldAssignment?->is_required,
                        'sort_order' => $fieldAssignment?->sort_order,
                    ];
                })->sortBy(fn ($field) => [$field['enabled'] ? 0 : 1, $field['sort_order'] ?? PHP_INT_MAX])->values();

                return [
                    'id' => $section->id,
                    'section_name' => $section->section_name,
                    // Added by hand: can be renamed / deleted. step: the application form step (null = from the name)
                    'is_custom' => (bool) $section->is_custom,
                    'step' => $section->step,
                    'enabled' => (bool) $assignment?->is_enabled,
                    'sort_order' => $assignment?->sort_order,
                    'fields' => $sectionFields->map(fn ($field) => collect($field)->except('sort_order')->all())->all(),
                ];
            })
            ->sortBy(fn ($section) => [$section['enabled'] ? 0 : 1, $section['sort_order'] ?? PHP_INT_MAX])
            ->map(fn ($section) => collect($section)->except('sort_order')->all())
            ->values()
            ->all();
    }

    /**
     * Replace the visa's configuration with the submitted one. Only selected
     * sections and fields are sent, in display order; anything not sent is
     * deselected, so its assignment row is removed. A field sent under a
     * section other than its own is moved there for this visa only.
     *
     * @param  array<int, array{visa_section_id: int, fields?: array<int, array{visa_field_id: int, is_required?: bool}>}>  $sections
     */
    public function sync(Visa $visa, array $sections): void
    {
        $homes = VisaField::pluck('visa_section_id', 'id');

        DB::transaction(function () use ($visa, $sections, $homes) {
            $sectionIds = [];
            $fieldIds = [];

            foreach (array_values($sections) as $sectionOrder => $section) {
                $sectionIds[] = $section['visa_section_id'];

                $visa->sectionAssignments()->updateOrCreate(
                    ['visa_section_id' => $section['visa_section_id']],
                    ['is_enabled' => true, 'sort_order' => $sectionOrder],
                );

                foreach (array_values($section['fields'] ?? []) as $fieldOrder => $field) {
                    $fieldIds[] = $field['visa_field_id'];
                    $moved = (int) $homes->get($field['visa_field_id']) !== (int) $section['visa_section_id'];

                    $visa->fieldAssignments()->updateOrCreate(
                        ['visa_field_id' => $field['visa_field_id']],
                        [
                            'visa_section_id' => $moved ? $section['visa_section_id'] : null,
                            'is_enabled' => true,
                            'is_required' => (bool) ($field['is_required'] ?? false),
                            'sort_order' => $fieldOrder,
                        ],
                    );
                }
            }

            $visa->sectionAssignments()->whereNotIn('visa_section_id', $sectionIds)->delete();
            $visa->fieldAssignments()->whereNotIn('visa_field_id', $fieldIds)->delete();
        });
    }

    /**
     * A new section (Assign Field → Add Section). Sections are shared by every
     * visa, like fields; it is switched on straight away for the visa it was
     * added on (at the end), so its fields show in that visa's application.
     */
    public function createSection(Visa $visa, string $name, ?int $step): VisaSection
    {
        return DB::transaction(function () use ($visa, $name, $step) {
            $section = VisaSection::create([
                'section_name' => $name,
                'slug' => $this->uniqueSectionSlug($name),
                'status' => true,
                'is_custom' => true,
                'step' => $step,
            ]);
            $visa->sectionAssignments()->create([
                'visa_section_id' => $section->id,
                'is_enabled' => true,
                'sort_order' => (int) $visa->sectionAssignments()->max('sort_order') + 1,
            ]);

            return $section;
        });
    }

    /** Renames a section / changes its step (every visa using it sees the change). */
    public function updateSection(VisaSection $section, string $name, ?int $step): VisaSection
    {
        $section->update(['section_name' => $name, 'step' => $step]);

        return $section;
    }

    /**
     * Deletes a section added by hand, from every visa. Only when it has no
     * fields left (delete or move them first), so no answers are lost.
     */
    public function deleteSection(VisaSection $section): void
    {
        abort_unless($section->is_custom, 403, 'Only sections added by hand can be deleted.');
        if (VisaField::where('visa_section_id', $section->id)->where('status', true)->exists()
            || VisaFieldAssignment::where('visa_section_id', $section->id)->exists()) {
            throw \Illuminate\Validation\ValidationException::withMessages(['section' => 'Delete or move this section\'s fields first.']);
        }

        DB::transaction(function () use ($section) {
            $section->sectionAssignments()->delete();
            // Hidden fields (kept for old answers) keep their section: hide it then, don't delete it
            VisaField::where('visa_section_id', $section->id)->exists()
                ? $section->update(['status' => false])
                : $section->delete();
        });
    }

    private function uniqueSectionSlug(string $name): string
    {
        $base = Str::slug($name, '_') ?: 'section';
        $slug = $base;
        for ($i = 2; VisaSection::where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}_{$i}";
        }

        return $slug;
    }

    /**
     * A new field in a section (Assign Field → Add Field). Fields are shared
     * by every visa; it starts switched on only where it was added.
     *
     * @param  array{field_name: string, field_type: string, options?: array<int, string>, follow_up?: ?array}  $data
     */
    public function createField(VisaSection $section, array $data): VisaField
    {
        return VisaField::create([
            'visa_section_id' => $section->id,
            'field_name' => $data['field_name'],
            'slug' => $this->uniqueSlug($section->id, $data['field_name']),
            'field_type' => $data['field_type'],
            'options' => $this->cleanOptions($data['field_type'], $data['options'] ?? [], $data['follow_up'] ?? null, $data['declaration_text'] ?? null),
            'status' => true,
            'is_custom' => true,
        ]);
    }

    /**
     * Deletes a field created by hand, from every visa. If an application
     * already answered it, it's only hidden (kept, so those answers still show).
     *
     * @return bool true = removed completely, false = hidden (has answers)
     */
    public function deleteField(VisaField $field): bool
    {
        abort_unless($field->is_custom, 403, 'Only fields created by hand can be deleted.');

        return DB::transaction(function () use ($field) {
            VisaFieldAssignment::where('visa_field_id', $field->id)->delete();
            if (ApplicationFormAnswer::where('visa_field_id', $field->id)->exists()) {
                $field->update(['status' => false]);

                return false;
            }
            $field->delete();

            return true;
        });
    }

    /** How many visas use each field (for the delete warning). */
    public function usage(): array
    {
        return VisaFieldAssignment::where('is_enabled', true)
            ->selectRaw('visa_field_id, count(distinct visa_id) as n')
            ->groupBy('visa_field_id')
            ->pluck('n', 'visa_field_id')
            ->all();
    }

    /** Rename a field or change its type / options (seen by every visa that uses it). */
    public function updateField(VisaField $field, array $data): VisaField
    {
        $field->update([
            'field_name' => $data['field_name'],
            'field_type' => $data['field_type'],
            'options' => $this->cleanOptions($data['field_type'], $data['options'] ?? [], $data['follow_up'] ?? null, $data['declaration_text'] ?? null),
        ]);

        return $field;
    }

    /** A Declaration field's text (what the applicant accepts), or null. */
    public function declarationOf(VisaField $field): ?string
    {
        return $field->field_type === 'declaration' ? (($field->options ?? [])['text'] ?? null) : null;
    }

    /** A dropdown / radio / checkbox field's choices (none for other types). */
    public function choicesOf(VisaField $field): array
    {
        return in_array($field->field_type, VisaField::CHOICE_TYPES, true) ? array_values($field->options ?? []) : [];
    }

    /**
     * A Yes / No field's follow-up section: which answer opens it and its
     * fields — ['show_when' => 'Yes', 'fields' => [['name', 'type', 'required'], …]] — or null.
     */
    public function followUpOf(VisaField $field): ?array
    {
        $options = $field->options ?? [];

        return $field->field_type === 'yesno' && ! empty($options['fields']) ? $options : null;
    }

    /**
     * A Yes / No's follow-up section: which answer opens it and its fields. A
     * Yes / No among those fields may open its own section, up to
     * VisaField::FOLLOW_UP_DEPTH levels deep.
     */
    private function cleanFollowUp(?array $followUp, int $level): ?array
    {
        $fields = collect($followUp['fields'] ?? [])
            ->map(function ($f) use ($level) {
                $type = array_key_exists($f['type'] ?? '', VisaField::FOLLOW_UP_TYPES) ? $f['type'] : 'text';
                // The last level can't open another section, so no Yes / No there
                if ($type === 'yesno' && $level >= VisaField::FOLLOW_UP_DEPTH) {
                    $type = 'text';
                }
                // Dropdown / radio / checkboxes: their options (none given → a plain text box)
                $options = [];
                if (in_array($type, VisaField::CHOICE_TYPES, true)) {
                    $options = collect($f['options'] ?? [])->map(fn ($o) => trim((string) $o))->filter()->unique()->take(100)->values()->all();
                    if (! $options) {
                        $type = 'text';
                    }
                }
                $nested = $type === 'yesno' && $level < VisaField::FOLLOW_UP_DEPTH && is_array($f['follow_up'] ?? null)
                    ? $this->cleanFollowUp($f['follow_up'], $level + 1)
                    : null;

                return [
                    'name' => trim((string) ($f['name'] ?? '')),
                    'type' => $type,
                    'required' => (bool) ($f['required'] ?? false),
                ] + ($options ? ['options' => $options] : [])
                    + ($type === 'declaration' ? ['text' => trim((string) ($f['text'] ?? '')) ?: 'I confirm that the information given is true and correct.'] : [])
                    + ($nested ? ['follow_up' => $nested] : []);
            })
            ->filter(fn ($f) => $f['name'] !== '')
            ->unique(fn ($f) => mb_strtolower($f['name']))
            ->values()
            ->all();

        return $fields ? ['show_when' => ($followUp['show_when'] ?? 'Yes') === 'No' ? 'No' : 'Yes', 'fields' => $fields] : null;
    }

    /**
     * What a field type stores in options: the choices for dropdown / radio /
     * checkboxes, the follow-up section for Yes / No, nothing otherwise.
     */
    private function cleanOptions(string $type, array $options, ?array $followUp = null, ?string $declarationText = null): ?array
    {
        if ($type === 'declaration') {
            $text = trim((string) $declarationText);

            return $text !== '' ? ['text' => $text] : null;
        }

        if ($type === 'yesno') {
            return $this->cleanFollowUp($followUp, 1);
        }

        if (! in_array($type, VisaField::CHOICE_TYPES, true)) {
            return null;
        }

        return collect($options)
            ->map(fn ($option) => trim((string) $option))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function uniqueSlug(int $sectionId, string $name): string
    {
        $base = Str::slug($name, '_') ?: 'field';
        $slug = $base;
        for ($i = 2; VisaField::where('visa_section_id', $sectionId)->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}_{$i}";
        }

        return $slug;
    }
}
