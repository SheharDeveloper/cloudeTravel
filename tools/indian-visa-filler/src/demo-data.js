/**
 * Dummy applications (Settings → "Use demo data"), in the same shape the API
 * returns. All dummy people: no real data.
 *
 * Date of birth 1989-01-01 and nationality United Kingdom match the test
 * registration 47X9A84X2WXPDX3, because those are fixed on the site at
 * registration. Each demo tests a different branch of the form.
 */
const IVF_DEMO = [
    {
        id: 'demo-1',
        label: 'DEMO 1 – John Smith (single, engineer)',
        data: {
            surname: 'Smith', given_name: 'John David', gender: 'Male', date_of_birth: '1989-01-01',
            birth_place: 'London', birth_country: 'United Kingdom', national_id: '', religion: 'Christian',
            identity_marks: '', education: 'Graduate', nationality: 'United Kingdom', nationality_by: 'BY BIRTH',
            passport: { number: '123456789', issue_place: 'London', issue_date: '2020-03-15', expiry_date: '2030-03-14' },
            address: {
                present: { line1: '221B Baker Street', line2: 'London', country: 'United Kingdom', state: 'Greater London', postcode: 'NW1 6XE', phone: '02079460000', mobile_isd: '44', mobile: '7700900123' },
                permanent_same: true,
            },
            marital_status: 'Single',
            family: {
                father: { name: 'Robert Smith', nationality: 'United Kingdom', birth_place: 'Leeds', birth_country: 'United Kingdom' },
                mother: { name: 'Mary Smith', nationality: 'United Kingdom', birth_place: 'York', birth_country: 'United Kingdom' },
                grandparent_pakistan: false,
            },
            profession: {
                occupation: 'Engineer',
                employer: { name: 'Demo Engineering Ltd', designation: 'Site Engineer', address: '1 High Street, London', phone: '02079460001' },
                previous_occupation: '',
            },
        },
    },
    {
        id: 'demo-2',
        label: 'DEMO 2 – Emily Clarke (married, changed name, doctor)',
        data: {
            surname: 'Clarke', given_name: 'Emily Rose', previous_surname: 'Turner', previous_given_name: 'Emily Rose',
            gender: 'Female', date_of_birth: '1989-01-01',
            birth_place: 'Manchester', birth_country: 'United Kingdom', national_id: 'NA', religion: 'Christian',
            identity_marks: 'Mole on left cheek', education: 'Post Graduate', nationality: 'United Kingdom', nationality_by: 'BY BIRTH',
            passport: { number: '548812345', issue_place: 'Durham', issue_date: '2022-06-01', expiry_date: '2032-05-31' },
            address: {
                present: { line1: '14 Oak Avenue', line2: 'Manchester', country: 'UK', state: 'Greater Manchester', postcode: 'M14 5RT', phone: '01614960000', mobile_isd: '+44', mobile: '7700900456' },
                permanent: { line1: '9 Church Lane', line2: 'Bolton', line3: 'Lancashire' },
            },
            marital_status: 'Married',
            family: {
                father: { name: 'Peter Turner', nationality: 'United Kingdom', birth_place: 'Bolton', birth_country: 'United Kingdom' },
                mother: { name: 'Susan Turner', nationality: 'Ireland', birth_place: 'Cork', birth_country: 'Ireland' },
                spouse: { name: 'Daniel Clarke', nationality: 'United Kingdom', birth_place: 'Liverpool', birth_country: 'United Kingdom' },
                grandparent_pakistan: false,
            },
            profession: {
                occupation: 'Doctor',
                employer: { name: 'Demo City Hospital', designation: 'Consultant', address: '2 Hospital Road, Manchester', phone: '01614960001' },
                previous_occupation: 'Researcher',
            },
        },
    },
    {
        id: 'demo-3',
        label: 'DEMO 3 – Aarav Mehta (student, naturalized, 2nd passport)',
        data: {
            surname: 'Mehta', given_name: 'Aarav', gender: 'Male', date_of_birth: '1989-01-01',
            birth_place: 'Ahmedabad', birth_country: 'India', national_id: 'NA', religion: 'Hindu',
            identity_marks: '', education: 'Higher Secondary', nationality: 'United Kingdom',
            nationality_by: 'NATURALIZATION', previous_nationality: 'India',
            passport: { number: '701234567', issue_place: 'London', issue_date: '2023-01-10', expiry_date: '2033-01-09' },
            other_passport: { country: 'India', number: 'Z1234567', issue_date: '2015-04-20', issue_place: 'Ahmedabad', nationality: 'India' },
            address: {
                present: { line1: '5 College Road', line2: 'Leicester', country: 'United Kingdom', state: 'Leicestershire', postcode: 'LE1 7RH', phone: '01164960000', mobile_isd: '44', mobile: '7700900789' },
                permanent_same: true,
            },
            marital_status: 'Single',
            family: {
                father: { name: 'Raj Mehta', nationality: 'United Kingdom', previous_nationality: 'India', birth_place: 'Ahmedabad', birth_country: 'India' },
                mother: { name: 'Nisha Mehta', nationality: 'India', birth_place: 'Surat', birth_country: 'India' },
                grandparent_pakistan: false,
            },
            profession: {
                occupation: 'Student',
                occupation_of: 'Father',
                employer: { name: 'Demo Traders Ltd', designation: 'Director', address: '20 Market Street, Leicester', phone: '01164960001' },
                previous_occupation: '',
            },
        },
    },
    {
        id: 'demo-4',
        label: 'DEMO 4 – MISTAKES (should show red ❌)',
        data: {
            surname: 'Wrong', given_name: '', gender: 'Man', date_of_birth: '1990-02-30',
            birth_place: 'Paris', birth_country: 'Frnce', national_id: '', religion: 'Christianity',
            identity_marks: '', education: 'Degree', nationality: 'United Kingdom', nationality_by: 'BY BIRTH',
            passport: { number: '999', issue_place: 'Paris', issue_date: '2027-01-01', expiry_date: '2026-12-01' },
            address: {
                present: { line1: '1 Rue Test', line2: 'Paris', country: 'Englnd', state: 'Ile de France', postcode: '75001', phone: '01-ABC', mobile_isd: '', mobile: '7700ABC' },
                permanent_same: true,
            },
            marital_status: 'Widow',
            family: {
                father: { name: '', nationality: 'France', birth_place: 'Lyon', birth_country: 'France' },
                mother: { name: 'Anne Wrong', nationality: 'France', birth_place: 'Nice', birth_country: 'France' },
                grandparent_pakistan: false,
            },
            profession: { occupation: 'Enginer', employer: { name: '', address: '' } },
        },
    },
];
