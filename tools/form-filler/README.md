# CloudTravel Form Filler (Playwright)

Fills visa website forms from CloudTravel data, then reads every field back and
checks it. One engine, any number of websites: each website is a folder of
JSON maps. It **never** clicks Save / Continue / Submit and never does a CAPTCHA.

## Run
- First time: install Node.js (LTS). Double-click **start-filler.bat** (it installs, then starts).
- Or in a terminal: `npm install` once, then `npm start`.

Then:
1. Pick the website form and the application.
2. Chrome opens. Do the CAPTCHA / login and open the form.
3. In the black window type:
   - `f` fill this page · `c` check only · `p` capture this page's fields
   - `a` change application · `q` quit
4. Green ✅ = every field matches → check the page, click **Save** yourself.
   Red ❌ = problems listed (in the window and on the page) → don't save.

Site popups (confirm boxes) are shown in the black window and **you** answer them.

## Add a new website (no code)
1. `npm start` → `0` (New website) → name + start URL.
2. Open each page of that form and press `p`. A draft map is written to
   `forms/<site>/drafts/<page>.json` with every field's id, label, type and options.
3. In the draft, set each field's `"data"` (which CloudTravel field goes there),
   remove what's not needed, move the file to `forms/<site>/pages/`, and add it
   to `"pages"` in `forms/<site>/form.json`.
4. `npm run validate` checks the maps for mistakes.

## Map format (one page)
```json
{
  "page": "Family Details",
  "match": { "path": "/visa/FamilyDetails" },
  "fields": [
    { "id": "pres_add1", "label": "Street", "type": "text", "data": "address.present.line1", "max": 35 },
    { "id": "pres_country", "type": "country", "data": "address.present.country" },
    { "id": "marital_status", "type": "select", "data": "marital_status", "map": { "MARRIED": "0", "SINGLE": "1" } },
    { "id": "spouse_name", "type": "text", "data": "family.spouse.name", "when": { "data": "marital_status", "eq": "MARRIED" } },
    { "name": "appl.oth_ppt", "type": "radio", "choose": [{ "when": { "data": "other_passport", "truthy": true }, "value": "YES" }, { "value": "NO" }] }
  ],
  "rules": [{ "rule": "after", "field": "issue_date", "other": "expiry_date", "message": "Expiry must be after issue." }]
}
```
| Key | Meaning |
|---|---|
| `type` | `text`, `date` (→ DD/MM/YYYY), `select`, `country`, `checkbox`, `radio` |
| `data` | CloudTravel field path, e.g. `passport.number` |
| `sources` | pick the data path by condition (e.g. permanent address = present) |
| `choose` | value by condition (checkbox / radio) |
| `when` | field applies only if … (`eq`, `in`, `present`, `truthy`, `any`, `all`, `not`) |
| `map` | CloudTravel value → site option value |
| `default`, `required`, `max`, `pattern`, `strip` | value rules |
| `events` / `eventsWhen` | which page events to fire (avoid ones that open popups) |
| `manualFor` | values a person must select (declarations) |
| `fixedChecks` | values already on the page (from registration) that must match |
| `ignore` | page fields the map deliberately leaves alone |

## Data
`.env` (copy `.env.example`): `API_URL`, `API_TOKEN`. Empty = demo data
(`data/demo-applications.json`, which also shows the applicant shape).
Only `src/data.js` talks to the API.

## Forms
| Website | Pages mapped |
|---|---|
| India – Regular/Paper Visa | Applicant Details, Family Details |
