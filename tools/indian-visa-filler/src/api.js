/**
 * API adapter: the ONLY place that knows your API. When the real API is
 * ready, change the URLs and toApplicant() below; nothing else.
 *
 * Expected (until the real API is given):
 *   GET {baseUrl}/applications?search=...   -> { data: [{ id, label }] }
 *   GET {baseUrl}/applications/{id}         -> { data: { ...applicant fields } }
 *   Header: Authorization: Bearer {token}
 */
const IVF_API = (() => {
    async function request(settings, path) {
        const res = await fetch(settings.baseUrl.replace(/\/+$/, '') + path, {
            headers: { Accept: 'application/json', Authorization: `Bearer ${settings.token}` },
        });
        if (!res.ok) throw new Error(`API error ${res.status}`);
        return res.json();
    }

    /**
     * API response -> the applicant shape the pages use. Field-for-field,
     * no guessing: a missing value stays missing and is shown in red.
     */
    function toApplicant(d) {
        return {
            surname: d.surname,
            given_name: d.given_name,
            previous_surname: d.previous_surname,
            previous_given_name: d.previous_given_name,
            gender: d.gender,
            date_of_birth: d.date_of_birth,          // YYYY-MM-DD
            birth_place: d.birth_place,
            birth_country: d.birth_country,          // name or ISO-3 code
            national_id: d.national_id,
            religion: d.religion,
            religion_other: d.religion_other,
            identity_marks: d.identity_marks,
            education: d.education,
            nationality: d.nationality,
            nationality_by: d.nationality_by,        // BY BIRTH | NATURALIZATION
            previous_nationality: d.previous_nationality,
            passport: {
                number: d.passport?.number,
                issue_place: d.passport?.issue_place,
                issue_date: d.passport?.issue_date,  // YYYY-MM-DD
                expiry_date: d.passport?.expiry_date,
            },
            other_passport: d.other_passport ?? null, // { country, number, issue_date, issue_place, nationality }

            // Page 2 (Family Details)
            address: {
                present: d.address?.present ?? {},    // { line1, line2 (town/city), country, state, postcode, phone, mobile_isd, mobile }
                permanent_same: !!d.address?.permanent_same,
                permanent: d.address?.permanent ?? {}, // { line1, line2, line3 }
            },
            marital_status: d.marital_status,         // MARRIED | SINGLE | DIVORCEE
            family: {
                father: d.family?.father ?? {},       // { name, nationality, previous_nationality, birth_place, birth_country }
                mother: d.family?.mother ?? {},
                spouse: d.family?.spouse ?? {},
                grandparent_pakistan: d.family?.grandparent_pakistan ?? false,
                grandparent_details: d.family?.grandparent_details,
            },
            profession: d.profession ?? {},           // { occupation, occupation_other, occupation_of, employer: { name, designation, address, phone },
                                                      //   previous_occupation, previous_occupation_other, previous_military: { organization, designation, rank, posting } }
        };
    }

    // Demo data (Settings → "Use demo data"): see src/demo-data.js
    const DEMO = IVF_DEMO;

    async function listApplications(settings, search) {
        if (settings.demo) return DEMO.filter((a) => a.label.toLowerCase().includes((search || '').toLowerCase()));
        const json = await request(settings, `/applications?search=${encodeURIComponent(search || '')}`);
        return (json.data ?? json).map((a) => ({ id: a.id, label: a.label }));
    }

    async function getApplicant(settings, id) {
        if (settings.demo) return toApplicant(DEMO.find((a) => a.id === id).data);
        const json = await request(settings, `/applications/${encodeURIComponent(id)}`);
        return toApplicant(json.data ?? json);
    }

    return { listApplications, getApplicant };
})();
