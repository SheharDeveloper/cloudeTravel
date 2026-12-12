/**
 * Page 2: "Family Details Form" (indianvisaonline.gov.in/visa/FamilyDetails):
 * address, parents, marital status / spouse, grandparents, profession.
 * Field ids were read from the live page on 09 Nov 2026.
 *
 * Site popups (confirm dialogs) are avoided on purpose:
 *  - Marital status other than MARRIED, and Spouse country of birth, call a
 *    confirm() on change, so those fire only 'blur' (the site's validation).
 *  - The grandparent "YES" is a declaration the site asks a person to confirm,
 *    so the tool never selects it: the panel asks you to select it yourself.
 */
(function () {
    const PAGE_KEY = 'family-details';
    const N = window.IVF.normalize;
    const $ = (id) => document.getElementById(id);
    const up = (v) => String(v ?? '').trim().toUpperCase();
    const yes = (v) => v === true || ['YES', 'Y', 'TRUE', '1'].includes(up(v));

    const MARITAL = { MARRIED: '0', SINGLE: '1', UNMARRIED: '1', DIVORCED: '2', DIVORCEE: '2' };
    const OCC_OF = { F: 'F', FATHER: 'F', M: 'M', MOTHER: 'M', S: 'S', SPOUSE: 'S' };

    const pres = (a) => a.address?.present ?? {};
    const perm = (a) => (a.address?.permanent_same ? { line1: pres(a).line1, line2: pres(a).line2, line3: pres(a).state } : (a.address?.permanent ?? {}));
    const married = (a) => MARITAL[up(a.marital_status)] === '0';
    const occ = (a) => up(a.profession?.occupation);
    const prevOcc = (a) => up(a.profession?.previous_occupation);
    const military = (a) => !!a.profession?.previous_military && yes(a.profession.previous_military.served ?? true);

    function marital(a) {
        if (N.isEmpty(a.marital_status)) return N.fail('Missing');
        const v = MARITAL[up(a.marital_status)];
        return v ? N.ok(v) : N.fail(`Unknown marital status "${a.marital_status}"`);
    }

    function isd(a) {
        const v = pres(a).mobile_isd;
        if (N.isEmpty(v)) return N.ok('');
        return N.option(String(v).replace(/^\+/, ''), $('isd_code1'), { required: false });
    }

    const person = (prefix, get, label, required) => [
        { id: `${prefix}_nationality`, label: `${label} nationality`, type: 'select', value: (a) => N.country(get(a)?.nationality, $(`${prefix}_nationality`), { required }) },
        { id: `${prefix}_previous_nationality`, label: `${label} previous nationality`, type: 'select', value: (a) => N.country(get(a)?.previous_nationality, $(`${prefix}_previous_nationality`), { required: false }) },
        { id: `${prefix}_place_of_birth`, label: `${label} place of birth`, type: 'text', value: (a) => N.text(get(a)?.birth_place, { required, max: 50 }) },
    ];

    const fields = [
        // Present address
        { id: 'pres_add1', label: 'Present: House No./Street', type: 'text', value: (a) => N.text(pres(a).line1, { max: 35 }) },
        { id: 'pres_add2', label: 'Present: Village/Town/City', type: 'text', value: (a) => N.text(pres(a).line2, { max: 35 }) },
        { id: 'pres_country', label: 'Present: Country', type: 'select', value: (a) => N.country(pres(a).country, $('pres_country')) },
        { id: 'pres_add3', label: 'Present: State/Province/District', type: 'text', value: (a) => N.text(pres(a).state, { max: 35 }) },
        { id: 'pincode', label: 'Present: Postal/Zip Code', type: 'text', value: (a) => N.text(pres(a).postcode, { max: 15 }) },
        { id: 'pres_phone', label: 'Present: Phone No.', type: 'text', value: (a) => N.text(pres(a).phone, { max: 15 }) },
        { id: 'isd_code1', label: 'Mobile ISD code', type: 'select', value: isd },
        { id: 'mobile', label: 'Mobile No.', type: 'text', value: (a) => N.text(pres(a).mobile, { required: false, max: 11 }) },

        // Permanent address (filled directly; the "same address" box is left alone)
        { id: 'perm_address1', label: 'Permanent: House No./Street', type: 'text', value: (a) => N.text(perm(a).line1, { max: 35 }) },
        { id: 'perm_address2', label: 'Permanent: Village/Town/City', type: 'text', value: (a) => N.text(perm(a).line2, { required: false, max: 35 }) },
        { id: 'perm_address3', label: 'Permanent: State/Province/District', type: 'text', value: (a) => N.text(perm(a).line3, { required: false, max: 35 }) },

        // Father
        { id: 'fthrname', label: "Father's name", type: 'text', value: (a) => N.text(a.family?.father?.name, { max: 50 }) },
        ...person('father', (a) => a.family?.father, 'Father', true),
        { id: 'father_country_of_birth', label: 'Father country of birth', type: 'select', value: (a) => N.country(a.family?.father?.birth_country, $('father_country_of_birth')) },

        // Mother
        { id: 'mother_name', label: "Mother's name", type: 'text', value: (a) => N.text(a.family?.mother?.name, { max: 50 }) },
        ...person('mother', (a) => a.family?.mother, 'Mother', true),
        { id: 'mother_country_of_birth', label: 'Mother country of birth', type: 'select', value: (a) => N.country(a.family?.mother?.birth_country, $('mother_country_of_birth')) },

        // Marital status: only MARRIED fires 'change' (the others open a confirm popup)
        { id: 'marital_status', label: 'Marital status', type: 'select', value: marital, events: (v) => (v === '0' ? ['change', 'blur'] : ['blur']) },
        { id: 'spouse_name', label: "Spouse's name", type: 'text', when: married, value: (a) => N.text(a.family?.spouse?.name, { max: 50 }) },
        ...person('spouse', (a) => a.family?.spouse, 'Spouse', true).map((f) => ({ ...f, when: married })),
        { id: 'spouse_country_of_birth', label: 'Spouse country of birth', type: 'select', when: married, value: (a) => N.country(a.family?.spouse?.birth_country, $('spouse_country_of_birth')), events: ['blur'] },

        // Grandparents from Pakistan: NO is filled; YES must be selected by a person
        { id: 'grandparent_flag', label: 'Grandparents Pakistan nationals?', type: 'radio', name: 'appl.grandparent_flag', value: (a) => N.ok(yes(a.family?.grandparent_pakistan) ? 'YES' : 'NO'), manual: (v) => v === 'YES' },
        { id: 'grandparent_details', label: 'Grandparent details', type: 'text', when: (a) => yes(a.family?.grandparent_pakistan), value: (a) => N.text(a.family?.grandparent_details, { max: 50 }) },

        // Profession
        { id: 'occupation', label: 'Present occupation', type: 'select', value: (a) => N.option(a.profession?.occupation, $('occupation')) },
        { id: 'occupationOther', label: 'Occupation (other)', type: 'text', when: (a) => occ(a) === 'OTHERS', value: (a) => N.text(a.profession?.occupation_other, { max: 30 }) },
        {
            id: 'occ_flag', label: 'Occupation details of (father/mother/spouse)', type: 'select',
            when: (a) => ['STUDENT', 'HOUSE WIFE', 'MINOR'].includes(occ(a)),
            value: (a) => { const v = OCC_OF[up(a.profession?.occupation_of)]; return v ? N.ok(v) : N.fail(N.isEmpty(a.profession?.occupation_of) ? 'Missing' : `Unknown "${a.profession.occupation_of}"`); },
        },
        { id: 'empname', label: 'Employer name/business', type: 'text', value: (a) => N.text(a.profession?.employer?.name, { max: 50 }) },
        { id: 'empdesignation', label: 'Designation', type: 'text', value: (a) => N.text(a.profession?.employer?.designation, { required: false, max: 50 }) },
        { id: 'empaddress', label: 'Employer address', type: 'text', value: (a) => N.text(a.profession?.employer?.address, { max: 50 }) },
        { id: 'empphone', label: 'Employer phone', type: 'text', value: (a) => N.text(a.profession?.employer?.phone, { required: false, max: 15 }) },
        { id: 'previous_occupation', label: 'Past occupation', type: 'select', value: (a) => N.option(a.profession?.previous_occupation, $('previous_occupation'), { required: false }) },
        { id: 'previous_occupation_details', label: 'Past occupation (other)', type: 'text', when: (a) => prevOcc(a) === 'OTHERS', value: (a) => N.text(a.profession?.previous_occupation_other, { max: 100 }) },

        // Military / police / security organisation in the past
        { id: 'prev_org', label: 'Served in military/police/security?', type: 'radio', name: 'appl.prev_org', value: (a) => N.ok(military(a) ? 'YES' : 'NO') },
        { id: 'previous_organization', label: 'Organisation', type: 'text', when: military, value: (a) => N.text(a.profession.previous_military.organization, { max: 50 }) },
        { id: 'previous_designation', label: 'Designation (military)', type: 'text', when: military, value: (a) => N.text(a.profession.previous_military.designation, { max: 50 }) },
        { id: 'previous_rank', label: 'Rank', type: 'text', when: military, value: (a) => N.text(a.profession.previous_military.rank, { max: 50 }) },
        { id: 'previous_posting', label: 'Place of posting', type: 'text', when: military, value: (a) => N.text(a.profession.previous_military.posting, { max: 50 }) },
    ];

    // Hidden by the site unless needed; the tool doesn't use them
    const IGNORED = ['pres_add3_chn', 'isd_code2', 'sameAddress_id'];

    function rules(a, values) {
        const errors = [];
        if (values.mobile && !values.isd_code1) errors.push('Mobile number given without an ISD code.');
        if (values.pres_phone && !/^[0-9+\-\s]+$/.test(values.pres_phone)) errors.push('Phone number may only contain digits, +, - and spaces.');
        if (values.mobile && !/^[0-9]+$/.test(values.mobile)) errors.push('Mobile number may only contain digits.');
        return errors;
    }

    window.IVF.pages = (window.IVF.pages || []).filter((p) => p.key !== PAGE_KEY);
    window.IVF.pages.push({
        key: PAGE_KEY,
        title: 'Family Details',
        matches: () => /\/visa\/FamilyDetails/i.test(location.pathname) || document.querySelector('form')?.getAttribute('action') === 'FamilyDetails',
        fields,
        ignored: IGNORED,
        rules,
    });
})();
