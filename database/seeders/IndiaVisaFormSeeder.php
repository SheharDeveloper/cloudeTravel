<?php

namespace Database\Seeders;

use App\Models\Visa;
use App\Models\VisaField;
use App\Models\VisaSection;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * The Indian Regular/Paper visa form (indianvisaonline.gov.in): its sections
 * and fields, in the government's order, then assigned to the first visa.
 *
 *   php artisan db:seed --class=IndiaVisaFormSeeder
 *
 * Safe to run again: sections / fields are matched by slug (updated, never
 * duplicated) and the assignment is refreshed.
 *
 * A field's slug is its id on the government website (pages 1–2 read from the
 * live form), so the form filler can match the answers.
 * Each field: [slug, name, type, required, options | follow-up | declaration text]
 */
class IndiaVisaFormSeeder extends Seeder
{
    public function run(): void
    {
        $assign = [];

        DB::transaction(function () use (&$assign) {
            foreach ($this->sections() as $sectionSlug => [$sectionName, $fields]) {
                $section = VisaSection::updateOrCreate(
                    ['slug' => $sectionSlug],
                    ['section_name' => $sectionName, 'status' => true],
                );

                $fieldRows = [];
                foreach ($fields as $f) {
                    [$slug, $name, $type, $required] = $f;
                    $field = VisaField::updateOrCreate(
                        ['visa_section_id' => $section->id, 'slug' => $slug],
                        [
                            'field_name' => $name,
                            'field_type' => $type,
                            'options' => $this->options($type, $f[4] ?? null),
                            'status' => true,
                        ],
                    );
                    $fieldRows[] = [$field->id, $required];
                }
                $assign[] = [$section->id, $fieldRows];
            }

            // Assigned to the first visa: these sections first (government order),
            // the visa's other sections after them
            $visa = Visa::orderBy('id')->first();
            if (! $visa) {
                return;
            }
            $visa->sectionAssignments()
                ->whereNotIn('visa_section_id', array_column($assign, 0))
                ->increment('sort_order', count($assign));

            foreach ($assign as $sectionOrder => [$sectionId, $fieldRows]) {
                $visa->sectionAssignments()->updateOrCreate(
                    ['visa_section_id' => $sectionId],
                    ['is_enabled' => true, 'sort_order' => $sectionOrder],
                );
                foreach ($fieldRows as $fieldOrder => [$fieldId, $required]) {
                    $visa->fieldAssignments()->updateOrCreate(
                        ['visa_field_id' => $fieldId],
                        ['visa_section_id' => null, 'is_enabled' => true, 'is_required' => $required, 'sort_order' => $fieldOrder],
                    );
                }
            }
        });

        $visa = Visa::orderBy('id')->first();
        $this->command?->info(sprintf(
            'India visa form: %d sections, %d fields%s.',
            count($assign),
            array_sum(array_map(fn ($s) => count($s[1]), $assign)),
            $visa ? " assigned to visa #{$visa->id} ({$visa->uid})" : ' (no visa to assign them to yet)',
        ));
    }

    /** What the field stores in "options": choices, a Yes / No follow-up, or a declaration's text. */
    private function options(string $type, mixed $extra): ?array
    {
        return match ($type) {
            'select', 'radio', 'checkbox' => array_values($extra ?? []),
            'yesno' => $extra,
            'declaration' => ['text' => $extra],
            default => null,
        };
    }

    /** A Yes / No's follow-up: the fields shown when it's answered $when. */
    private function followUp(array $fields, string $when = 'Yes'): array
    {
        return ['show_when' => $when, 'fields' => array_map(
            fn ($f) => ['name' => $f[0], 'type' => $f[1], 'required' => $f[2]],
            $fields,
        )];
    }

    private function details(): array
    {
        return $this->followUp([['Please give details', 'textarea', true]]);
    }

    private function parent(string $p, string $who): array
    {
        return [
            ["{$p}_nationality", "{$who}'s Nationality/Region", 'country', true],
            ["{$p}_previous_nationality", "{$who}'s Previous Nationality/Region", 'country', false],
            ["{$p}_place_of_birth", "{$who}'s Place of Birth", 'text', true],
            ["{$p}_country_of_birth", "{$who}'s Country/Region of Birth", 'country', true],
        ];
    }

    private function sections(): array
    {
        $occupations = [
            'Air Force', 'Business Person', 'Cameraman', 'Charity/Social Worker', 'Chartered Accountant',
            'College/University Teacher', 'Defence', 'Diplomat', 'Doctor', 'Engineer', 'Film Producer',
            'Government Service', 'House Wife', 'Journalist', 'Labour', 'Lawyer', 'Media', 'Military',
            'Missionary', 'Navy', 'News Broadcaster', 'Official', 'Others', 'Paramilitary', 'Police', 'Press',
            'Private Service', 'Publisher', 'Reporter', 'Researcher', 'Retired', 'Sea Man', 'Security',
            'Self Employed/ Freelancer', 'Student', 'Trader', 'TV Producer', 'Un-Employed', 'UN Official',
            'Worker', 'Writer',
        ];

        return [
            // ---------- Page 1: Applicant Details ----------
            'india_applicant_details' => ['Applicant Details', [
                ['surname', 'Surname (as shown in your Passport)', 'text', false],
                ['givenName', 'Given Name/s (complete as in Passport)', 'text', true],
                ['changedSurnameCheck', 'Have you ever changed your name?', 'yesno', true, $this->followUp([
                    ['Previous Surname', 'text', true],
                    ['Previous Name', 'text', true],
                ])],
                ['gender', 'Gender', 'select', true, ['Male', 'Female', 'Transgender']],
                ['dob', 'Date of Birth', 'date', true],
                ['birth_place', 'Town/City of Birth', 'text', true],
                ['country_birth', 'Country/Region of Birth', 'country', true],
                ['nic_number', 'Citizenship/National ID No. (NA if not applicable)', 'text', true],
                ['religion', 'Religion', 'select', true, ['Bahai', 'Buddhism', 'Christian', 'Hindu', 'Islam', 'Jainism', 'Judaism', 'Others', 'Parsi', 'Sikh', 'Zoroastrian']],
                ['religion_other', 'Religion (if Others, please specify)', 'text', false],
                ['identity_marks', 'Visible Identification Marks', 'text', true],
                ['education', 'Educational Qualification', 'select', true, ['Below Matriculation', 'Graduate', 'Higher Secondary', 'Illiterate', 'Matriculation', 'NA Being Minor', 'Others', 'Post Graduate', 'Professional']],
                ['nationality', 'Nationality', 'country', true],
                ['nationality_by', 'Did you acquire Nationality by birth or by naturalization?', 'select', true, ['By Birth', 'Naturalization']],
                ['prev_nationality', 'Previous Nationality/Region (if by naturalization)', 'country', false],
            ]],
            'india_passport_details' => ['Passport Details', [
                ['passport_no', 'Passport Number', 'text', true],
                ['passport_issue_place', 'Place of Issue', 'text', true],
                ['passport_issue_date', 'Date of Issue', 'date', true],
                ['passport_expiry_date', 'Date of Expiry (minimum 6 months validity)', 'date', true],
                ['oth_ppt', 'Any other valid Passport/Identity Certificate (IC) held?', 'yesno', true, $this->followUp([
                    ['Country/Region of Issue', 'country', true],
                    ['Passport/IC No.', 'text', true],
                    ['Date of Issue', 'date', true],
                    ['Place of Issue', 'text', true],
                    ['Nationality mentioned therein', 'country', true],
                ])],
            ]],

            // ---------- Page 2: Address, Family, Profession ----------
            'india_address_details' => ["Applicant's Address Details", [
                ['pres_add1', 'Present Address: House No./Street', 'text', true],
                ['pres_add2', 'Present Address: Village/Town/City', 'text', true],
                ['pres_country', 'Present Address: Country', 'country', true],
                ['pres_add3', 'Present Address: State/Province/District', 'text', true],
                ['pincode', 'Postal/Zip Code', 'text', true],
                ['pres_phone', 'Phone No.', 'tel', true],
                ['isd_code1', 'Mobile ISD Code (e.g. 44)', 'text', false],
                ['mobile', 'Mobile No.', 'tel', false],
                ['sameAddress', 'Is your permanent address the same as your present address?', 'yesno', true, $this->followUp([
                    ['Permanent Address: House No./Street', 'text', true],
                    ['Permanent Address: Village/Town/City', 'text', false],
                    ['Permanent Address: State/Province/District', 'text', false],
                ], 'No')],
            ]],
            'india_family_details' => ['Family Details', [
                ['fthrname', "Father's Name", 'text', true],
                ...$this->parent('father', 'Father'),
                ['mother_name', "Mother's Name", 'text', true],
                ...$this->parent('mother', 'Mother'),
                ['marital_status', 'Marital Status', 'select', true, ['Married', 'Single', 'Divorcee']],
                ['spouse_name', "Spouse's Name (if married)", 'text', false],
                ['spouse_nationality', "Spouse's Nationality/Region (if married)", 'country', false],
                ['spouse_previous_nationality', "Spouse's Previous Nationality/Region", 'country', false],
                ['spouse_place_of_birth', "Spouse's Place of Birth (if married)", 'text', false],
                ['spouse_country_of_birth', "Spouse's Country/Region of Birth (if married)", 'country', false],
                ['grandparent_flag', 'Were your Grandfather/Grandmother (paternal/maternal) Pakistan Nationals or belong to Pakistan held area?', 'yesno', true, $this->details()],
            ]],
            'india_profession' => ['Profession / Occupation Details', [
                ['occupation', 'Present Occupation', 'select', true, $occupations],
                ['occupationOther', 'Occupation (if Others, please specify)', 'text', false],
                ['occ_flag', 'Occupation details of (if Student / House Wife / Minor)', 'select', false, ['Father', 'Mother', 'Spouse']],
                ['empname', 'Employer Name/Business', 'text', true],
                ['empdesignation', 'Designation', 'text', false],
                ['empaddress', 'Employer Address', 'text', true],
                ['empphone', 'Employer Phone', 'tel', false],
                ['previous_occupation', 'Past Occupation, if any', 'select', false, $occupations],
                ['previous_occupation_details', 'Past Occupation (if Others, please specify)', 'text', false],
                ['prev_org', 'Are/were you in a Military/Semi-Military/Police/Security Organization?', 'yesno', true, $this->followUp([
                    ['Organization', 'text', true],
                    ['Designation', 'text', true],
                    ['Rank', 'text', true],
                    ['Place of Posting', 'text', true],
                ])],
            ]],

            // ---------- Page 3: Visa details, previous visit, references ----------
            'india_visa_details' => ['Details of Visa Sought', [
                ['places_to_visit', 'Places to be Visited', 'text', true],
                ['places_to_visit2', 'Places to be Visited (line 2)', 'text', false],
                ['duration_of_visa', 'Duration of Visa (in months)', 'number', true],
                ['no_of_entries', 'No. of Entries', 'select', true, ['Single', 'Double', 'Triple', 'Multiple']],
                ['journey_date', 'Expected Date of Journey', 'date', true],
                ['port_of_arrival', 'Port of Arrival in India', 'text', true],
                ['port_of_exit', 'Expected Port of Exit from India', 'text', true],
            ]],
            'india_previous_visit' => ['Previous Visa / Other Information', [
                ['old_visa_flag', 'Have you ever visited India before?', 'yesno', true, $this->followUp([
                    ['Address of stay during your last visit', 'text', true],
                    ['Cities previously visited in India (comma separated)', 'textarea', true],
                    ['Last Indian Visa No./Currently valid Indian Visa No.', 'text', true],
                    ['Type of Visa', 'text', true],
                    ['Place of Issue', 'text', true],
                    ['Date of Issue', 'date', true],
                ])],
                ['refuse_flag', 'Has permission to visit or to extend stay in India previously been refused?', 'yesno', true, $this->followUp([
                    ['If so, when and by whom (Control No. and date)', 'text', true],
                ])],
                ['country_visited', 'Countries Visited in Last 10 Years (comma separated)', 'textarea', false],
                ['saarc_flag', 'Have you visited SAARC countries (except your own country) during the last 3 years?', 'yesno', true, $this->followUp([
                    ['Countries, year and number of visits', 'textarea', true],
                ])],
            ]],
            'india_references' => ['References', [
                ['nameofsponsor_ind', 'Reference Name in India', 'text', true],
                ['add1ofsponsor_ind', 'Reference Address in India', 'text', true],
                ['add2ofsponsor_ind', 'Reference Address in India (line 2)', 'text', false],
                ['stateofsponsor_ind', 'State (India)', 'text', true],
                ['districtofsponsor_ind', 'District (India)', 'text', true],
                ['phoneofsponsor_ind', 'Reference Phone in India', 'tel', true],
                ['nameofsponsor_msn', 'Reference Name in Home Country', 'text', true],
                ['add1ofsponsor_msn', 'Reference Address in Home Country', 'text', true],
                ['add2ofsponsor_msn', 'Reference Address in Home Country (line 2)', 'text', false],
                ['phoneofsponsor_msn', 'Reference Phone in Home Country', 'tel', true],
            ]],

            // ---------- Page 4: Security questions + declaration ----------
            'india_security_questions' => ['Security Questions', [
                ['security_arrested', 'Have you ever been arrested/ prosecuted/ convicted by Court of Law of any country?', 'yesno', true, $this->details()],
                ['security_refused', 'Have you ever been refused entry / deported by any country including India?', 'yesno', true, $this->details()],
                ['security_trafficking', 'Have you ever been engaged in Human trafficking/ Drug trafficking/ Child abuse/ Crime against women/ Economic offense/ Financial fraud?', 'yesno', true, $this->details()],
                ['security_cyber', 'Have you ever been engaged in Cyber crime/ Terrorist activities/ Sabotage/ Espionage/ Genocide/ Political killing/ other act of violence?', 'yesno', true, $this->details()],
                ['security_views', 'Have you ever by any means or medium, expressed views that justify or glorify terrorist violence or that may encourage others to terrorist acts or other serious criminal acts?', 'yesno', true, $this->details()],
                ['security_asylum', 'Have you sought asylum (political or otherwise) in any country?', 'yesno', true, $this->details()],
                ['declaration', 'Declaration', 'declaration', true, 'I hereby declare that the information furnished above is correct to the best of my knowledge and belief. In case the information is found false at any stage, I am liable for legal action/deportation/blacklisting or any other action as deemed fit by the Government of India.'],
            ]],

            // ---------- Page 5: Photo ----------
            'india_photograph' => ['Photograph', [
                ['photo', 'Photograph (JPEG, 10 KB–1 MB, at least 350×350 px, front facing, white background)', 'file', true],
            ]],
        ];
    }
}
