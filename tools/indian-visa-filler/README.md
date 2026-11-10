# CloudTravel – Indian Visa Filler (Chrome extension)

Fills the Indian visa online form (indianvisaonline.gov.in) from CloudTravel
data, then reads every field back and compares it. It **never** clicks Save,
Continue or Submit, and it does not solve the CAPTCHA: a person does those.

## Install (once)
1. Chrome → `chrome://extensions` → turn on **Developer mode**.
2. **Load unpacked** → choose this folder (`tools/indian-visa-filler`).
3. Pin the extension. Click it → **Settings** → API URL + token
   (or tick **Use demo data** to try it without the API).

## Use
1. Open indianvisaonline.gov.in, type the CAPTCHA, open the form.
2. Click the extension → find the application → **Fill this page**.
3. A panel shows each field: ✅ = matches, ❌ = problem. Green header = page verified.
4. Fix any ❌, press **Check again**, then click **Save and Continue** yourself.

## How mistakes are prevented
- `src/normalize.js`: strict conversion. A dropdown value must equal a real
  option (or a listed alias); dates must be real dates. No closest-match guessing.
- `src/pages/*.js`: one file per form page, using the site's real field ids.
- `src/filler.js`: fills, reads every field back, checks rules (passport dates,
  6-month validity), checks registration values (date of birth, nationality),
  and flags any field on the site the tool doesn't know (the form changed).

## API (to connect)
Only `src/api.js` knows the API. Currently expected:
- `GET {baseUrl}/applications?search=` → `{ data: [{ id, label }] }`
- `GET {baseUrl}/applications/{id}` → `{ data: { surname, given_name, gender,
  date_of_birth (YYYY-MM-DD), birth_place, birth_country, national_id, religion,
  identity_marks, education, nationality, nationality_by, passport: { number,
  issue_place, issue_date, expiry_date }, other_passport } }`
- Header `Authorization: Bearer {token}`

## Pages
| Page | File | Status |
|---|---|---|
| 1. Applicant Details (`/visa/BasicDetails`) | `src/pages/basic-details.js` | Done |
| 2. Family Details: address, parents, marital, profession (`/visa/FamilyDetails`) | `src/pages/family-details.js` | Done, tested on the live site |
| 3+. Visa details, previous visits, references, … | — | To map |

## Site popups
Some site fields open a browser `confirm()` popup when changed (marital status
other than Married, spouse country of birth, grandparent "Yes"). The tool sets
those without triggering the popup, and never answers the grandparent "Yes"
declaration: the panel asks the person to select it.
