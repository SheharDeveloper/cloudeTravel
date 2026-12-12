/**
 * Page 1: "Applicant Details Form" (indianvisaonline.gov.in/visa/BasicDetails).
 * Field ids were read from the live page on 09 Nov 2026.
 *
 * Each field: the site element id, a label, how to get its value from the
 * applicant data (a strict normalize result), and when it applies.
 * Fields are filled in this order; a checkbox / radio comes before the
 * fields it reveals.
 */
(function () {
    const PAGE_KEY = 'basic-details';
    const N = window.IVF.normalize;
    const $ = (id) => document.getElementById(id);
    const yes = (v) => v === true || ['YES', 'Y', 'TRUE', '1'].includes(String(v ?? '').trim().toUpperCase());

    const hasPrevName = (a) => !N.isEmpty(a.previous_surname) || !N.isEmpty(a.previous_given_name);
    const isNaturalized = (a) => String(a.nationality_by ?? '').toUpperCase().startsWith('NATURAL');
    const otherReligion = (a) => String(a.religion ?? '').trim().toUpperCase() === 'OTHERS';
    const hasOtherPassport = (a) => !!a.other_passport && yes(a.other_passport.held ?? true);

    const fields = [
        { id: 'surname', label: 'Surname', type: 'text', value: (a) => N.text(a.surname, { required: false, max: 50 }) },
        { id: 'givenName', label: 'Given Name/s', type: 'text', value: (a) => N.text(a.given_name, { max: 50 }) },

        { id: 'changedSurnameCheck', label: 'Changed name?', type: 'checkbox', value: (a) => N.ok(hasPrevName(a)) },
        { id: 'prev_surname', label: 'Previous Surname', type: 'text', when: hasPrevName, value: (a) => N.text(a.previous_surname, { required: false, max: 50 }) },
        { id: 'prev_given_name', label: 'Previous Given Name', type: 'text', when: hasPrevName, value: (a) => N.text(a.previous_given_name, { required: false, max: 50 }) },

        { id: 'gender', label: 'Gender', type: 'select', value: (a) => N.gender(a.gender) },
        { id: 'birth_place', label: 'Town/City of birth', type: 'text', value: (a) => N.text(a.birth_place, { max: 50 }) },
        { id: 'country_birth', label: 'Country/Region of birth', type: 'select', value: (a) => N.country(a.birth_country, $('country_birth')) },
        { id: 'nic_number', label: 'Citizenship/National Id No.', type: 'text', value: (a) => N.text(N.isEmpty(a.national_id) ? 'NA' : a.national_id, { max: 30 }) },

        { id: 'religion', label: 'Religion', type: 'select', value: (a) => N.option(a.religion, $('religion')) },
        { id: 'religion_other', label: 'Religion (other)', type: 'text', when: otherReligion, value: (a) => N.text(a.religion_other, { max: 50 }) },

        { id: 'identity_marks', label: 'Visible identification marks', type: 'text', value: (a) => N.text(N.isEmpty(a.identity_marks) ? 'NONE' : a.identity_marks, { max: 50 }) },
        { id: 'education', label: 'Educational Qualification', type: 'select', value: (a) => N.option(a.education, $('education')) },

        { id: 'nationality_by', label: 'Nationality by birth / naturalization', type: 'select', value: (a) => N.option(isNaturalized(a) ? 'NATURALIZATION' : (N.isEmpty(a.nationality_by) ? '' : 'BY BIRTH'), $('nationality_by')) },
        { id: 'prev_nationality', label: 'Previous Nationality', type: 'select', when: isNaturalized, value: (a) => N.country(a.previous_nationality, $('prev_nationality')) },

        { id: 'passport_no', label: 'Passport Number', type: 'text', value: (a) => N.text(a.passport?.number, { max: 14 }) },
        { id: 'passport_issue_place', label: 'Place of Issue', type: 'text', value: (a) => N.text(a.passport?.issue_place, { max: 50 }) },
        { id: 'passport_issue_date', label: 'Date of Issue', type: 'text', value: (a) => N.date(a.passport?.issue_date) },
        { id: 'passport_expiry_date', label: 'Date of Expiry', type: 'text', value: (a) => N.date(a.passport?.expiry_date) },

        // Radio: picked by its value (YES / NO) within the group name
        { id: 'oth_ppt', label: 'Other passport held', type: 'radio', name: 'appl.oth_ppt', value: (a) => N.ok(hasOtherPassport(a) ? 'YES' : 'NO') },
        { id: 'other_ppt_country_issue', label: 'Other passport: country of issue', type: 'select', when: hasOtherPassport, value: (a) => N.country(a.other_passport?.country, $('other_ppt_country_issue')) },
        { id: 'other_ppt_no', label: 'Other passport: number', type: 'text', when: hasOtherPassport, value: (a) => N.text(a.other_passport?.number, { max: 14 }) },
        { id: 'other_ppt_issue_date', label: 'Other passport: date of issue', type: 'text', when: hasOtherPassport, value: (a) => N.date(a.other_passport?.issue_date) },
        { id: 'other_ppt_issue_place', label: 'Other passport: place of issue', type: 'text', when: hasOtherPassport, value: (a) => N.text(a.other_passport?.issue_place, { max: 50 }) },
        { id: 'other_ppt_nat', label: 'Other passport: nationality', type: 'select', when: hasOtherPassport, value: (a) => N.country(a.other_passport?.nationality, $('other_ppt_nat')) },
    ];

    /** Values the site already holds from registration (shown as text): must match. */
    function fixedChecks(a) {
        const checks = [];
        const pageText = document.body.innerText.toUpperCase();
        const dob = N.date(a.date_of_birth);
        if (!dob.ok) checks.push({ label: 'Date of Birth', ok: false, expected: a.date_of_birth ?? '', actual: '', note: dob.error });
        else checks.push({ label: 'Date of Birth (from registration)', ok: pageText.includes(dob.value), expected: dob.value, actual: pageText.includes(dob.value) ? dob.value : 'different on site', note: pageText.includes(dob.value) ? '' : 'Registered date differs — cannot be changed here' });
        if (!N.isEmpty(a.nationality)) {
            const nat = N.country(a.nationality, $('country_birth'));
            const natText = nat.ok ? $('country_birth').querySelector(`option[value="${nat.value}"]`)?.text.trim().toUpperCase() : null;
            const found = !!natText && pageText.includes(natText);
            checks.push({ label: 'Nationality (from registration)', ok: found, expected: natText ?? a.nationality, actual: found ? natText : 'different on site', note: found ? '' : 'Registered nationality differs' });
        }
        return checks;
    }

    /** Business rules: checked on the values that will be filled. */
    function rules(a, values) {
        const errors = [];
        const issue = values.passport_issue_date, expiry = values.passport_expiry_date;
        if (issue && expiry) {
            const i = N.toDate(issue), e = N.toDate(expiry);
            const today = new Date();
            const sixMonths = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 6, today.getUTCDate()));
            if (e <= i) errors.push('Passport expiry date must be after the issue date.');
            if (i > today) errors.push('Passport issue date is in the future.');
            if (e < sixMonths) errors.push('Passport must be valid for at least 6 more months.');
        }
        const dob = N.date(a.date_of_birth);
        if (dob.ok && issue && N.toDate(issue) < N.toDate(dob.value)) errors.push('Passport issue date is before the date of birth.');
        return errors;
    }

    window.IVF.pages = (window.IVF.pages || []).filter((p) => p.key !== PAGE_KEY);
    window.IVF.pages.push({
        key: PAGE_KEY,
        title: 'Applicant Details',
        matches: () => /\/visa\/BasicDetails/i.test(location.pathname) || document.querySelector('form')?.getAttribute('action') === 'BasicDetails',
        fields,
        fixedChecks,
        rules,
    });
})();
