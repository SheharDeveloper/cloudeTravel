/**
 * Forms: fill an uploaded PDF form (a sample already filled in) with a client's
 * details. Each value found on the PDF is covered with white and the client's
 * value is written in the same place, at the same size, so the page looks the
 * same. Which value becomes what is set once per form (Forms → Set up fields).
 */

// tick: writes an "X" when the client detail equals the "fixed" value (check boxes)
// image: draws an uploaded image (e.g. the photo) inside the box: x, y = its bottom-left, w × h its size
export type FieldMode = 'keep' | 'blank' | 'field' | 'text' | 'tick' | 'image';

export interface PdfFormField {
    id: number;
    page: number; // 1-based
    // Position in PDF points: x, y = start of the text's baseline (from the page's bottom-left)
    x: number;
    y: number;
    w: number;
    h: number;
    size: number; // font size
    text: string; // the value on the sample PDF
    label: string; // what it is, e.g. "Child's name"
    mode: FieldMode;
    source: string | null; // CloudTravel field slug (mode "field")
    fixed: string | null; // fixed text (mode "text")
    format: string; // dates: '' (as is), 'DD-MM-YYYY', 'DD/MM/YYYY', 'DD MMM YYYY', 'DD.MM.YYYY', 'YYYY-MM-DD'
    upper: boolean;
    // Placed by hand on a blank form (not a value found on the sample): nothing to cover
    placed?: boolean;
    // Text style: font family, bold, italic (default Helvetica, regular)
    font?: FontFamily;
    bold?: boolean;
    italic?: boolean;
}

export type FontFamily = 'helvetica' | 'times' | 'courier';

export const FONT_FAMILIES: { value: FontFamily; label: string; css: string }[] = [
    { value: 'helvetica', label: 'Helvetica', css: 'Helvetica, Arial, sans-serif' },
    { value: 'times', label: 'Times', css: '"Times New Roman", Times, serif' },
    { value: 'courier', label: 'Courier', css: '"Courier New", Courier, monospace' },
];

/** The CSS for a box's text style, so the page shows it as it prints. */
export function fontCss(f: { font?: FontFamily; bold?: boolean; italic?: boolean }) {
    return {
        fontFamily: (FONT_FAMILIES.find((x) => x.value === f.font) ?? FONT_FAMILIES[0]).css,
        fontWeight: f.bold ? 700 : 400,
        fontStyle: f.italic ? 'italic' : 'normal',
    } as const;
}

/** A new box placed by hand at this PDF point (baseline start), for a blank form. */
export function placedField(id: number, page: number, x: number, y: number): PdfFormField {
    return { id, page, x, y, w: 150, h: 10, size: 10, text: '', label: '', mode: 'field', source: null, fixed: null, format: '', upper: true, placed: true };
}

export const DATE_FORMATS = [
    '', 'DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'DD MMM YYYY', 'DD-MMM-YYYY', 'DD/MMM/YYYY',
    'DD MMMM YYYY', 'MMMM DD, YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD',
];

/** How each date style looks (for the picker), e.g. "15 JAN 1990". */
export const dateExample = (format: string) => (format ? formatDate('1990-01-15', format) : 'Not a date');

async function loadPdfJs() {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
}

export async function openPdf(bytes: ArrayBuffer) {
    const pdfjs = await loadPdfJs();
    return pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
}

/** Every piece of text on the PDF (the filled-in values), with its position. */
export async function findValues(bytes: ArrayBuffer): Promise<PdfFormField[]> {
    const doc = await openPdf(bytes);
    const fields: PdfFormField[] = [];
    let id = 1;
    for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        for (const item of content.items) {
            if (!('str' in item)) continue;
            const text = item.str.trim();
            if (!text) continue;
            const [a, b, , , e, f] = item.transform as number[];
            const size = Math.hypot(a, b) || item.height || 10;
            fields.push({
                id: id++,
                page: p,
                x: e,
                y: f,
                w: item.width,
                h: item.height || size,
                size,
                text,
                label: '',
                mode: 'keep',
                source: null,
                fixed: null,
                format: /\d{2}[-/.]\d{2}[-/.]\d{4}|\d{1,2} [A-Z]{3} \d{4}/i.test(text) ? guessDateFormat(text) : '',
                upper: text === text.toUpperCase() && /[A-Z]/.test(text),
            });
        }
    }
    return fields;
}

function guessDateFormat(text: string): string {
    if (/^\d{2}-\d{2}-\d{4}$/.test(text)) return 'DD-MM-YYYY';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return 'DD/MM/YYYY';
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(text)) return 'DD.MM.YYYY';
    if (/^\d{1,2} [A-Za-z]{3} \d{4}$/.test(text)) return 'DD MMM YYYY';
    return '';
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

/** A date written in the field's format (input: YYYY-MM-DD, DD-MM-YYYY or DD/MM/YYYY). */
function formatDate(value: string, format: string): string {
    let d: string, m: string, y: string;
    let r = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (r) [, y, m, d] = r;
    else if ((r = value.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})$/))) [, d, m, y] = r;
    else if ((r = value.match(/^(\d{4})\/(\d{2})\/(\d{2})$/))) [, y, m, d] = r;
    else return value; // not a date we know: as it is
    const mon = MONTHS[Number(m) - 1] ?? m;
    const month = MONTH_NAMES[Number(m) - 1] ?? m;
    switch (format) {
        case 'DD-MM-YYYY': return `${d}-${m}-${y}`;
        case 'DD/MM/YYYY': return `${d}/${m}/${y}`;
        case 'DD.MM.YYYY': return `${d}.${m}.${y}`;
        case 'DD MMM YYYY': return `${d} ${mon} ${y}`;
        case 'YYYY-MM-DD': return `${y}-${m}-${d}`;
        case 'YYYY/MM/DD': return `${y}/${m}/${d}`;
        case 'DD-MMM-YYYY': return `${d}-${mon}-${y}`;
        case 'DD/MMM/YYYY': return `${d}/${mon}/${y}`;
        case 'DD MMMM YYYY': return `${d} ${month} ${y}`;
        case 'MMMM DD, YYYY': return `${month} ${d}, ${y}`;
        case 'MM/DD/YYYY': return `${m}/${d}/${y}`;
        default: return value;
    }
}

/** What a field shows for this client ('' = nothing), or null when it stays as on the sample. */
export function valueFor(field: PdfFormField, values: Record<string, string>): string | null {
    let v: string;
    if (field.mode === 'keep') return null;
    if (field.mode === 'tick') {
        // "X" when the client's answer is the box's option (e.g. Nationality acquired = "By Birth")
        const answer = ((field.source && values[field.source]) || '').trim().toLowerCase();
        const option = (field.fixed ?? '').trim().toLowerCase();
        return answer !== '' && option !== '' && (answer === option || answer.startsWith(`${option} `) || answer.startsWith(`${option} —`)) ? 'X' : '';
    }
    if (field.mode === 'image') return null; // drawn as a picture, not text
    if (field.mode === 'blank') v = '';
    else if (field.mode === 'text') v = field.fixed ?? '';
    else v = (field.source && values[field.source]) || '';
    if (v && field.format) v = formatDate(v, field.format);
    return field.upper ? v.toUpperCase() : v;
}

/** Box id => text typed on one application's copy of the form (Form tab → Edit). */
export type FormEdits = Record<string, string>;

/** Edit → Add text: a text placed anywhere on one application's copy (PDF points, baseline start). */
export interface CustomText {
    id: string;
    page: number;
    x: number;
    y: number;
    size: number;
    text: string;
    // Its own text style (default Helvetica, regular)
    font?: FontFamily;
    bold?: boolean;
    italic?: boolean;
}

/**
 * A value typed for one box (Edit, or a test value) in the box's own style:
 * its date style and CAPITALS, like the client data would be.
 */
export function styledTyped(field: PdfFormField, typed: string): string {
    if (field.mode !== 'field' && field.mode !== 'text') return typed;
    return valueFor({ ...field, mode: 'field', source: '__typed' }, { __typed: typed }) ?? typed;
}

const editFor = (field: PdfFormField, edits: FormEdits): string | undefined => edits[String(field.id)];

/** What a box will print for this application: its edit, else the client data, else the sample's own text. */
export function shownValue(field: PdfFormField, values: Record<string, string>, edits: FormEdits = {}): string {
    return editFor(field, edits) ?? valueFor(field, values) ?? field.text;
}

/**
 * The size a box's text prints at: its own size, made smaller (down to 5)
 * when the text is wider than its print room — measured in the browser in
 * the box's font, so the page shows what the PDF prints.
 */
let measureCtx: CanvasRenderingContext2D | null = null;
export function fittedSize(field: PdfFormField, text: string): number {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    if (!measureCtx || !text) return field.size;
    const css = fontCss(field);
    const room = roomOf(field);
    let size = field.size;
    const width = (s: number) => {
        measureCtx!.font = `${css.fontStyle} ${css.fontWeight} ${s}px ${css.fontFamily}`;
        return measureCtx!.measureText(text).width;
    };
    while (size > 5 && width(size) > room) size -= 0.25;
    return size;
}

/** A box's print room in points (as wide as its sample, with room for a longer value). */
export const roomOf = (field: PdfFormField) => Math.max(field.w * 1.6, field.size * 14);

/**
 * An uploaded image (JPG / PNG / WEBP…) as PNG bytes, for the PDF: the
 * browser decodes it and redraws it, so any format it can show works.
 */
async function imageAsPng(url: string): Promise<Uint8Array> {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('The image could not be loaded.');
    const bitmap = await createImageBitmap(await res.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    const blob: Blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be read.'))), 'image/png'));
    canvas.width = canvas.height = 0;
    return new Uint8Array(await blob.arrayBuffer());
}

/**
 * A text box made into a photo box: the same top-left corner, 100 × 100 pt
 * (or narrower, if the box was), hanging down from where it was placed.
 */
export function toImageBox(field: PdfFormField): PdfFormField {
    if (field.mode === 'image') return field;
    const w = Math.min(field.w, 100);
    const h = 100;
    return { ...field, mode: 'image', w, h, y: field.y + field.size - h, upper: false };
}

/**
 * The box as it's drawn for this client: a box linked to a client detail that
 * is an uploaded image (e.g. the photo) shows the picture, even when it was
 * set up as text. Null for a box that isn't an image.
 */
export function imageBoxFor(field: PdfFormField, images: Record<string, string>): PdfFormField | null {
    if (field.mode === 'image') return field;
    if (field.mode === 'field' && field.source && images[field.source]) return toImageBox(field);
    return null;
}

/** Where an image fits inside its box (keeping its shape, centred). */
export function fitImage(boxW: number, boxH: number, imgW: number, imgH: number) {
    const scale = Math.min(boxW / imgW, boxH / imgH);
    const w = imgW * scale;
    const h = imgH * scale;
    return { w, h, dx: (boxW - w) / 2, dy: (boxH - h) / 2 };
}

// Pages are redrawn as images at this resolution (about 216 dpi)
const RENDER_SCALE = 3;

/**
 * The sample PDF with each set-up value replaced by the client's.
 *
 * The sample person's values must not survive hidden under a white box (they
 * could be copied or searched), so each page is first redrawn as an image of
 * itself, the sample values are painted over on it, and the client's values
 * are written on top as real text. Returns the new PDF and the labels of
 * linked fields that had no value.
 */
export async function fillPdf(
    bytes: ArrayBuffer,
    fields: PdfFormField[],
    values: Record<string, string>,
    edits: FormEdits = {},
    custom: CustomText[] = [],
    images: Record<string, string> = {}, // client detail slug => URL of its uploaded image
) {
    // What each box prints: an edit for this application wins over the client data
    // (a box showing an uploaded image prints no text)
    // (a typed edit is written in the box's date style and CAPITALS too)
    const textOf = (f: PdfFormField): string | null => {
        if (imageBoxFor(f, images)) return null;
        const typed = editFor(f, edits);
        return typed !== undefined ? styledTyped(f, typed) : valueFor(f, values);
    };
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
    const source = await openPdf(bytes);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    // A box's font (family + bold / italic), embedded once each
    const fontCache = new Map<string, Awaited<ReturnType<typeof pdf.embedFont>>>();
    const STANDARD: Record<FontFamily, [string, string, string, string]> = {
        helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
        times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
        courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
    };
    const fontFor = async (f: { font?: FontFamily; bold?: boolean; italic?: boolean }) => {
        const name = STANDARD[f.font ?? 'helvetica'][(f.bold ? 1 : 0) + (f.italic ? 2 : 0)];
        if (!fontCache.has(name)) fontCache.set(name, await pdf.embedFont(name));
        return fontCache.get(name)!;
    };
    const missing: string[] = [];
    const pages = [];

    for (let p = 1; p <= source.numPages; p++) {
        const sourcePage = await source.getPage(p);
        const base = sourcePage.getViewport({ scale: 1 });
        const viewport = sourcePage.getViewport({ scale: RENDER_SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await sourcePage.render({ canvasContext: ctx, viewport }).promise;

        // Paint over every sample value that changes, on the image itself
        ctx.fillStyle = '#fff';
        // (Boxes placed on a blank form cover nothing: the dotted lines stay)
        // (A kept sample value is covered too once it's edited for this application)
        for (const field of fields.filter((f) => f.page === p && !f.placed && textOf(f) !== null)) {
            const t = viewport.transform as number[];
            const pt = (x: number, y: number) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
            const [x1, y1] = pt(field.x - 1, field.y + field.size * 0.95);
            const [x2, y2] = pt(field.x + field.w + 1, field.y - field.size * 0.3);
            ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        }

        const image = await pdf.embedJpg(await (await fetch(canvas.toDataURL('image/jpeg', 0.92))).arrayBuffer());
        const page = pdf.addPage([base.width, base.height]);
        page.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
        pages.push({ page, viewBox: (sourcePage.view as number[]) });
        canvas.width = canvas.height = 0; // free the memory
    }

    for (const field of fields) {
        const text = textOf(field);
        if (text === null) continue; // keep the sample's value (it's in the image)
        const target = pages[field.page - 1];
        if (!target) continue;
        // Text positions are in the sample's own coordinates; the new page starts at 0,0
        const [vx, vy] = target.viewBox;
        const page = target.page;
        const x = field.x - vx;
        const y = field.y - vy;

        if (!text) {
            if (field.mode === 'field' && editFor(field, edits) === undefined) missing.push(field.label || field.text || `Box ${field.id}`);
            continue;
        }
        // Helvetica writes Latin characters only; anything else becomes "?"
        const safe = text.replace(/[^ -~ -ÿ]/g, '?');
        // Same size as the sample; smaller if it would run far past the sample's width
        const room = roomOf(field);
        let size = field.size;
        const boxFont = await fontFor(field);
        while (size > 5 && boxFont.widthOfTextAtSize(safe, size) > room) size -= 0.25;
        page.drawText(safe, { x, y, size, font: boxFont, color: rgb(0, 0, 0) });
    }

    // Image boxes: the client's uploaded image, fitted inside the box
    // (also a text box linked to an uploaded image, e.g. the photo)
    const imageFields = fields.map((f) => imageBoxFor(f, images) ?? (f.mode === 'image' ? f : null)).filter((f): f is PdfFormField => f !== null);
    for (const field of imageFields) {
        const target = pages[field.page - 1];
        const url = field.source ? images[field.source] : undefined;
        if (!target) continue;
        if (!url) {
            missing.push(field.label || `Image box ${field.id}`);
            continue;
        }
        try {
            const image = await pdf.embedPng(await imageAsPng(url));
            const fit = fitImage(field.w, field.h, image.width, image.height);
            const [vx, vy] = target.viewBox;
            target.page.drawImage(image, { x: field.x - vx + fit.dx, y: field.y - vy + fit.dy, width: fit.w, height: fit.h });
        } catch {
            missing.push(`${field.label || 'Image'} (could not be read)`);
        }
    }

    // Texts added anywhere on this application's copy (Edit → Add text)
    for (const t of custom) {
        const target = pages[t.page - 1];
        if (!target || !t.text.trim()) continue;
        const [vx, vy] = target.viewBox;
        target.page.drawText(t.text.replace(/[^\x20-\x7E -ÿ]/g, '?'), {
            x: t.x - vx, y: t.y - vy, size: t.size, font: await fontFor(t), color: rgb(0, 0, 0),
        });
    }

    return { bytes: await pdf.save(), missing };
}

/** Opens a PDF (bytes) in a new tab, or saves it with this file name. */
export function openOrSave(bytes: Uint8Array, fileName: string, mode: 'view' | 'download') {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
    if (mode === 'view') {
        window.open(url, '_blank', 'noopener');
    } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
