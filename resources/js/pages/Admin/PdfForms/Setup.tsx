import { router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { DATE_FORMATS, FONT_FAMILIES, dateExample, fillPdf, findValues, fittedSize, fontCss, openOrSave, openPdf, placedField, toImageBox, valueFor, type FieldMode, type FontFamily, type PdfFormField } from '@/lib/pdfFormFill';
import FieldPicker from '@/components/FieldPicker';

type Option = { value: string; label: string; group: string; type: string };

interface Props {
    form: { uid: string; name: string; file_name: string; fields: PdfFormField[]; fields_saved_at: string | null };
    options: Option[];
    flash?: { success?: string | null };
}

const MODES: { value: FieldMode; label: string }[] = [
    { value: 'field', label: 'Client detail' },
    { value: 'tick', label: 'Tick (X) a box if…' },
    { value: 'text', label: 'Fixed text' },
    { value: 'blank', label: 'Leave blank' },
    { value: 'image', label: 'Photo / image' },
    { value: 'keep', label: 'Keep as on the sample' },
];

const COLORS: Record<FieldMode, string> = {
    field: '#198754', // green: filled from CloudTravel
    tick: '#6f42c1', // purple: an X in a check box
    text: '#0d6efd', // blue: fixed text
    blank: '#fd7e14', // orange: emptied
    keep: '#adb5bd', // grey: unchanged
    image: '#d63384', // pink: an uploaded image (e.g. the photo)
};

const SCALE = 1.4;

/**
 * Forms → Set up fields: every value found on the sample PDF, numbered on the
 * page; for each, what it becomes for a client (a CloudTravel field, fixed
 * text, blank, or kept as it is). Done once per form.
 */
export default function PdfFormSetup() {
    const { form, options, flash } = usePage().props as unknown as Props;
    // A box linked to an uploaded file (e.g. Photo) as text becomes a photo box
    const isFileSource = (source: string | null) => !!source && options.find((o) => o.value === source)?.type === 'file';
    const [fields, setFields] = useState<PdfFormField[]>(() =>
        (form.fields ?? []).map((f) => (f.mode === 'field' && isFileSource(f.source) ? toImageBox(f) : f)),
    );
    const [pages, setPages] = useState<{ width: number; height: number; transform: number[] }[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(() => (form.fields ?? []).some((f) => f.mode === 'field' && isFileSource(f.source)));
    const [selected, setSelected] = useState<number | null>(null);
    // Test values: shown on the boxes to check text size / place; never saved
    const [testOn, setTestOn] = useState(true);
    const [tests, setTests] = useState<Record<number, string>>({});
    const [previewing, setPreviewing] = useState(false);
    const [filter, setFilter] = useState<'all' | 'todo'>('all');
    // Blank forms: click on the page to place a box where an answer goes
    const [addMode, setAddMode] = useState(false);
    const drag = useRef<{ id: number; startX: number; startY: number; x: number; y: number } | null>(null);
    const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
    const bytesRef = useRef<ArrayBuffer | null>(null);

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash?.success]);

    // Load the PDF: draw its pages; find its values the first time
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/admin/pdf-forms/${form.uid}/file`, { credentials: 'same-origin' });
                if (!res.ok) throw new Error(`The PDF could not be loaded (${res.status}).`);
                const bytes = await res.arrayBuffer();
                bytesRef.current = bytes;
                const doc = await openPdf(bytes);
                const info = [];
                for (let p = 1; p <= doc.numPages; p++) {
                    const page = await doc.getPage(p);
                    const viewport = page.getViewport({ scale: SCALE });
                    info.push({ width: viewport.width, height: viewport.height, transform: viewport.transform as number[] });
                }
                if (cancelled) return;
                setPages(info);
                // Draw once the canvases exist
                requestAnimationFrame(async () => {
                    for (let p = 1; p <= doc.numPages; p++) {
                        const canvas = canvasRefs.current[p - 1];
                        if (!canvas) continue;
                        const page = await doc.getPage(p);
                        const viewport = page.getViewport({ scale: SCALE });
                        canvas.width = viewport.width;
                        canvas.height = viewport.height;
                        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
                    }
                });
                // A new form starts empty: boxes are added by hand (Add field);
                // "Detect values" finds the values of a sample that's already filled in
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'The PDF could not be read.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [form.uid]);

    const patch = (id: number, change: Partial<PdfFormField>) => {
        setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...change } : f)));
        setDirty(true);
    };

    // Boxes still "Keep as on the sample" change nothing: remove them all
    const removeUnused = () => {
        setFields((prev) => prev.filter((f) => f.mode !== 'keep'));
        setDirty(true);
    };

    // Detect values (a sample that's already filled in): keeps the settings of values still in the same place
    const detectAgain = async () => {
        if (!bytesRef.current) return;
        const found = await findValues(bytesRef.current);
        const same = (a: PdfFormField, b: PdfFormField) => a.page === b.page && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
        setFields(found.map((f) => {
            const old = fields.find((o) => same(o, f));
            return old ? { ...old, id: f.id, text: f.text, w: f.w, h: f.h, size: f.size } : f;
        }));
        setDirty(true);
        toast.success(`${found.length} values found.`);
    };

    const save = () => {
        setSaving(true);
        router.put(`/admin/pdf-forms/${form.uid}/fields`, { fields } as never, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setDirty(false),
            onError: (errors) => toast.error(Object.values(errors)[0] || 'Could not save the fields.'),
            onFinish: () => setSaving(false),
        });
    };

    const optionLabel = (value: string | null) => options.find((o) => o.value === value)?.label ?? value ?? '';

    const todo = (f: PdfFormField) => (f.mode === 'field' || f.mode === 'tick' || f.mode === 'image') && !f.source;

    // The picker lists only client details not used by another box yet (each
    // detail once); a box keeps its own choice. Tick boxes see every detail,
    // because several check boxes share one (Birth ☐ / Descent ☐ / … all read
    // "Nationality by birth or naturalization").
    const optionsFor = (f: PdfFormField) => {
        if (f.mode === 'tick') return options;
        const used = new Set(
            fields
                .filter((o) => o.id !== f.id && (o.mode === 'field' || o.mode === 'image') && o.source)
                .map((o) => o.source as string),
        );
        return options.filter((o) => o.value === f.source || !used.has(o.value));
    };
    const remove = (id: number) => {
        setFields((prev) => prev.filter((f) => f.id !== id));
        setDirty(true);
    };

    // Viewport pixels on a page → PDF point (the inverse of the page's transform)
    const toPdf = (page: number, px: number, py: number) => {
        const [a, b, c, d, e, f] = pages[page - 1].transform;
        const det = a * d - b * c;
        return [(d * (px - e) - c * (py - f)) / det, (-b * (px - e) + a * (py - f)) / det];
    };

    // Add field: a click on the page places a box there (its text starts at the click)
    const placeAt = (page: number) => (e: React.MouseEvent<HTMLDivElement>) => {
        if (!addMode) return;
        const r = e.currentTarget.getBoundingClientRect();
        const [x, y] = toPdf(page, e.clientX - r.left, e.clientY - r.top);
        const id = fields.reduce((m, f) => Math.max(m, f.id), 0) + 1;
        setFields((prev) => [...prev, placedField(id, page, x, y)]);
        setDirty(true);
        select(id);
    };

    // Drag a placed box to move it
    const startDrag = (f: PdfFormField) => (e: React.PointerEvent) => {
        if (!f.placed) return;
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { id: f.id, startX: e.clientX, startY: e.clientY, x: f.x, y: f.y };
    };
    const onDrag = (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d) return;
        // Pixels → points: the drawn page is SCALE times bigger, and PDF y goes up
        patch(d.id, { x: d.x + (e.clientX - d.startX) / SCALE, y: d.y - (e.clientY - d.startY) / SCALE });
    };
    const endDrag = () => {
        drag.current = null;
    };
    // Nothing set up yet (no box that changes anything)
    const blankForm = !loading && fields.every((f) => f.mode === 'keep');
    const linked = fields.filter((f) => f.mode !== 'keep').length;
    const shown = fields.filter((f) => filter === 'all' || f.mode === 'keep' || todo(f));

    // ---------- test values (not saved) ----------
    // A sample in the box's own style (date format, CAPITALS): a date for a
    // date field, otherwise "Test <what it is>"; a typed test value wins
    const sampleFor = (f: PdfFormField): string => {
        if (f.mode === 'tick') return 'X';
        if (f.mode !== 'field') return valueFor(f, {}) ?? '';
        const type = options.find((o) => o.value === f.source)?.type;
        const raw = type === 'date' || f.format ? '1990-01-15' : `Test ${f.label || optionLabel(f.source) || 'value'}`;
        return valueFor(f, f.source ? { [f.source]: raw } : {}) ?? raw;
    };
    const testOf = (f: PdfFormField) => {
        const typed = tests[f.id];
        if (typed === undefined) return sampleFor(f);
        // A typed test value follows the box's date style and CAPITALS too
        return f.mode === 'field' || f.mode === 'text' ? valueFor({ ...f, mode: 'field', source: '__test' }, { __test: typed }) ?? typed : typed;
    };
    const shows = (f: PdfFormField) => f.mode !== 'keep' && f.mode !== 'image';

    // Preview PDF: the form filled with the test values (nothing is saved)
    const preview = async () => {
        if (!bytesRef.current) return;
        setPreviewing(true);
        try {
            const edits = Object.fromEntries(fields.filter(shows).map((f) => [String(f.id), testOf(f)]));
            const result = await fillPdf(bytesRef.current, fields, {}, edits);
            openOrSave(result.bytes, `${form.name} (test).pdf`, 'view');
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'The preview could not be made.');
        } finally {
            setPreviewing(false);
        }
    };

    // A field's box on the drawn page (viewport pixels)
    const boxOf = (f: PdfFormField) => {
        const t = pages[f.page - 1]?.transform;
        if (!t) return null;
        const pt = (x: number, y: number) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
        // An image box: x, y is its bottom-left corner, w × h its size
        const [x1, y1] = f.mode === 'image' ? pt(f.x, f.y + f.h) : pt(f.x, f.y + f.size * 0.92);
        const [x2, y2] = f.mode === 'image' ? pt(f.x + f.w, f.y) : pt(f.x + f.w, f.y - f.size * 0.28);
        return { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    };

    const select = (id: number) => {
        setSelected(id);
        document.getElementById(`pdf-field-row-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    return (
        <div>
            <Toaster position="top-right" />
            <div className="page-title d-flex justify-content-between align-items-center flex-wrap gap-2">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>Set up fields</h1></li>
                        <li className="breadcrumb-item"><a href="/admin/pdf-forms">Forms</a></li>
                        <li className="breadcrumb-item active">{form.name}</li>
                    </ol>
                </nav>
                <div className="d-flex gap-2 align-items-center">
                    <small className="text-muted">{linked} of {fields.length} values change for a client</small>
                    <button
                        type="button"
                        className={`btn btn-sm ${addMode ? 'btn-success' : 'btn-outline-success'}`}
                        onClick={() => setAddMode((v) => !v)}
                        disabled={loading}
                        title="Click on the page where an answer goes"
                    >
                        <i className={`fa ${addMode ? 'fa-check' : 'fa-plus'} me-1`}></i>{addMode ? 'Adding: click the page' : 'Add field'}
                    </button>
                    {fields.some((f) => f.mode === 'keep') && (
                        <button type="button" className="btn btn-outline-danger btn-sm" onClick={removeUnused} disabled={loading}
                            title='Remove every box still set to "Keep as on the sample" (they change nothing)'>
                            <i className="fa fa-eraser me-1"></i>Remove unused ({fields.filter((f) => f.mode === 'keep').length})
                        </button>
                    )}
                    <button type="button" className="btn btn-outline-secondary btn-sm" onClick={detectAgain} disabled={loading}
                        title="For a sample that's already filled in: box every value found on it">
                        <i className="fa fa-search me-1"></i>Detect values
                    </button>
                    <div className="form-check form-switch mb-0 small" title="Show test text on the boxes, to check size and place (not saved)">
                        <input className="form-check-input" type="checkbox" id="test-values" checked={testOn} onChange={(e) => setTestOn(e.target.checked)} />
                        <label className="form-check-label" htmlFor="test-values">Test values</label>
                    </div>
                    <button type="button" className="btn btn-outline-primary btn-sm" onClick={preview} disabled={loading || previewing || !fields.some(shows)}
                        title="Open the form filled with the test values (nothing is saved)">
                        <i className={`fa ${previewing ? 'fa-spinner fa-spin' : 'fa-file-pdf'} me-1`}></i>Preview PDF
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || !dirty || loading}>
                        <i className={`fa ${saving ? 'fa-spinner fa-spin' : 'fa-save'} me-1`}></i>{saving ? 'Saving…' : 'Save'}
                    </button>
                </div>
            </div>

            <div className="alert alert-info py-2 small">
                <i className="fa fa-info-circle me-1"></i>
                Each number is a value on the sample. Choose what it becomes for a client:
                <span className="badge ms-2" style={{ background: COLORS.field }}>Client detail</span>
                <span className="badge ms-1" style={{ background: COLORS.text }}>Fixed text</span>
                <span className="badge ms-1" style={{ background: COLORS.blank }}>Leave blank</span>
                <span className="badge ms-1" style={{ background: COLORS.keep }}>Keep</span>
                <span className="badge ms-1" style={{ background: COLORS.tick }}>Tick</span>
                {' '}— click a box to jump to it.
            </div>

            {blankForm && (
                <div className="alert alert-warning py-2 small">
                    <i className="fa fa-pen me-1"></i>
                    <strong>Nothing set up yet.</strong> Click <strong>Add field</strong>, then click on the page
                    where each answer goes — e.g. on the dotted line after “SURNAME:”. Choose its client detail, and drag the box to move it.
                    For check boxes (e.g. Citizenship by Birth ☐) choose <strong>Tick (X) a box if…</strong>.
                    If this PDF is a sample that's <em>already filled in</em>, use <strong>Detect values</strong> to box each value instead.
                </div>
            )}

            <div className="row g-3">
                {/* The PDF with numbered boxes */}
                <div className="col-xl-7">
                    <div className="card h-auto">
                        <div className="card-body p-2" style={{ maxHeight: '78vh', overflow: 'auto', background: '#eef0f3' }}>
                            {loading && <div className="text-center py-5 text-muted"><i className="fa fa-spinner fa-spin me-2"></i>Reading the PDF…</div>}
                            {pages.map((p, i) => (
                                <div
                                    key={i}
                                    className="position-relative mx-auto mb-3 shadow-sm"
                                    style={{ width: p.width, height: p.height, background: '#fff', cursor: addMode ? 'crosshair' : 'default' }}
                                    onClick={placeAt(i + 1)}
                                    onPointerMove={onDrag}
                                    onPointerUp={endDrag}
                                >
                                    <canvas ref={(el) => { canvasRefs.current[i] = el; }} style={{ position: 'absolute', inset: 0 }} />
                                    {fields.filter((f) => f.page === i + 1).map((f) => {
                                        const box = boxOf(f);
                                        if (!box) return null;
                                        const color = todo(f) ? '#dc3545' : COLORS[f.mode];
                                        return (
                                            <button
                                                key={f.id}
                                                type="button"
                                                title={`${f.id}. ${f.text || f.label || 'New box'}${f.placed ? ' — drag to move' : ''}`}
                                                onClick={(e) => { e.stopPropagation(); select(f.id); }}
                                                onPointerDown={startDrag(f)}
                                                className="position-absolute p-0 border-0"
                                                style={{
                                                    ...box,
                                                    outline: `2px ${f.placed ? 'dashed' : 'solid'} ${color}`,
                                                    background: selected === f.id ? `${color}55` : `${color}22`,
                                                    cursor: f.placed ? 'move' : 'pointer',
                                                    touchAction: 'none',
                                                }}
                                            >
                                                <span className="position-absolute badge" style={{ background: color, top: -14, left: -2, fontSize: 9, padding: '1px 4px' }}>{f.id}</span>
                                                {testOn && shows(f) && (
                                                    // The test value at its print size (on a filled sample it covers the old value, as printing does)
                                                    <span
                                                        className="position-absolute text-nowrap"
                                                        style={{
                                                            left: 1,
                                                            bottom: f.size * 0.28 * SCALE,
                                                            ...fontCss(f),
                                                            // The size it prints at (smaller when too wide for its room)
                                                            fontSize: fittedSize(f, testOf(f)) * SCALE * 0.95,
                                                            lineHeight: 1,
                                                            color: '#0b3d91',
                                                            background: f.placed ? 'transparent' : '#fff',
                                                            pointerEvents: 'none',
                                                        }}
                                                    >
                                                        {testOf(f)}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* What each value becomes */}
                <div className="col-xl-5">
                    <div className="card h-auto">
                        <div className="card-header d-flex justify-content-between align-items-center py-2">
                            <h6 className="card-title mb-0">Values ({fields.length})</h6>
                            <div className="btn-group btn-group-sm">
                                <button type="button" className={`btn ${filter === 'all' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setFilter('all')}>All</button>
                                <button type="button" className={`btn ${filter === 'todo' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setFilter('todo')}>To do</button>
                            </div>
                        </div>
                        <div className="card-body p-0" style={{ maxHeight: '74vh', overflow: 'auto' }}>
                            {shown.map((f) => (
                                <div
                                    key={f.id}
                                    id={`pdf-field-row-${f.id}`}
                                    className="p-2 border-bottom"
                                    style={{ background: selected === f.id ? '#fff8e1' : undefined, borderLeft: `4px solid ${todo(f) ? '#dc3545' : COLORS[f.mode]}` }}
                                    onClick={() => setSelected(f.id)}
                                >
                                    <div className="d-flex align-items-center gap-2 mb-1">
                                        <span className="badge bg-dark">{f.id}</span>
                                        <span className="fw-semibold small text-truncate" title={f.text}>
                                            {f.placed ? <span className="text-success">Placed box</span> : f.text}
                                        </span>
                                        <small className="text-muted ms-auto">p.{f.page}</small>
                                        {f.placed && (
                                            <button type="button" className="btn btn-link btn-sm p-0 text-danger" onClick={(e) => { e.stopPropagation(); remove(f.id); }} title="Remove this box">
                                                <i className="fa fa-trash"></i>
                                            </button>
                                        )}
                                    </div>
                                    <div className="row g-1">
                                        <div className="col-6">
                                            <input
                                                className="form-control form-control-sm"
                                                placeholder="What is it? e.g. Child's name"
                                                value={f.label}
                                                maxLength={150}
                                                onChange={(e) => patch(f.id, { label: e.target.value })}
                                                aria-label={`Label for value ${f.id}`}
                                            />
                                        </div>
                                        <div className="col-6">
                                            <select
                                                className="form-select form-select-sm"
                                                value={f.mode}
                                                onChange={(e) => {
                                                    const mode = e.target.value as FieldMode;
                                                    // A placed tick box only needs room for its "X"
                                                    patch(f.id, f.placed && mode === 'tick' ? { mode, w: Math.ceil(f.size * 0.9) }
                                                        // A photo box: passport-photo shape, hanging down from where it was placed
                                                        : mode === 'image' && f.mode !== 'image' ? { mode, w: 100, h: 125, y: f.y - 115, upper: false }
                                                            : { mode });
                                                }}
                                                aria-label={`What value ${f.id} becomes`}
                                            >
                                                {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                                            </select>
                                        </div>
                                        {(f.mode === 'field' || f.mode === 'tick' || f.mode === 'image') && (
                                            <div className="col-12">
                                                <FieldPicker
                                                    value={f.source}
                                                    options={optionsFor(f)}
                                                    invalid={todo(f)}
                                                    placeholder="Search the client detail… e.g. birth"
                                                    onChange={(v) => {
                                                        const label = f.label || (v ? optionLabel(v) : '');
                                                        // Picking an uploaded file (e.g. Photo) makes it a photo box
                                                        if (f.mode === 'field' && isFileSource(v)) {
                                                            const img = toImageBox({ ...f, source: v });
                                                            patch(f.id, { mode: 'image', source: v, label, w: img.w, h: img.h, y: img.y, upper: false });
                                                            toast.success('Photo / image box: drag it onto the photo square and set its size.');
                                                        } else {
                                                            patch(f.id, { source: v, label });
                                                        }
                                                    }}
                                                    ariaLabel={`CloudTravel field for value ${f.id}`}
                                                />
                                            </div>
                                        )}
                                        {f.mode === 'tick' && (
                                            <div className="col-12">
                                                <input
                                                    className="form-control form-control-sm"
                                                    placeholder='…when the answer is (e.g. "By Birth")'
                                                    value={f.fixed ?? ''}
                                                    maxLength={500}
                                                    onChange={(e) => patch(f.id, { fixed: e.target.value })}
                                                    aria-label={`Answer that ticks box ${f.id}`}
                                                />
                                            </div>
                                        )}
                                        {f.mode === 'image' && (
                                            <div className="col-12 d-flex align-items-center gap-2 small">
                                                <label className="d-flex align-items-center gap-1 mb-0">
                                                    Width
                                                    <input type="number" min={10} max={600} step={5} className="form-control form-control-sm" style={{ width: 80 }}
                                                        value={Math.round(f.w)} onChange={(e) => patch(f.id, { w: Math.max(10, Number(e.target.value) || 100) })} />
                                                </label>
                                                <label className="d-flex align-items-center gap-1 mb-0">
                                                    Height
                                                    <input type="number" min={10} max={800} step={5} className="form-control form-control-sm" style={{ width: 80 }}
                                                        value={Math.round(f.h)} onChange={(e) => patch(f.id, { h: Math.max(10, Number(e.target.value) || 125) })} />
                                                </label>
                                                <span className="text-muted">pt — the photo fits inside, keeping its shape</span>
                                            </div>
                                        )}
                                        {f.mode !== 'image' && f.mode !== 'keep' && (
                                            <div className="col-12 d-flex align-items-center gap-2 small">
                                                <label className="d-flex align-items-center gap-1 mb-0">
                                                    Text size
                                                    <input
                                                        type="number" min={5} max={30} step={0.5}
                                                        className="form-control form-control-sm" style={{ width: 70 }}
                                                        value={f.size}
                                                        onChange={(e) => patch(f.id, { size: Math.max(5, Number(e.target.value) || 10), h: Math.max(5, Number(e.target.value) || 10) })}
                                                    />
                                                </label>
                                                <label className="d-flex align-items-center gap-1 mb-0">
                                                    Width
                                                    <input
                                                        type="number" min={10} max={600} step={5}
                                                        className="form-control form-control-sm" style={{ width: 80 }}
                                                        value={Math.round(f.w)}
                                                        onChange={(e) => patch(f.id, { w: Math.max(10, Number(e.target.value) || 150) })}
                                                    />
                                                </label>
                                            </div>
                                        )}
                                        {f.mode !== 'image' && f.mode !== 'keep' && f.mode !== 'blank' && (
                                            <div className="col-12 d-flex align-items-center gap-2 small">
                                                <span className="text-muted">Style</span>
                                                <select className="form-select form-select-sm" style={{ width: 130 }} value={f.font ?? 'helvetica'}
                                                    onChange={(e) => patch(f.id, { font: e.target.value as FontFamily })} aria-label={`Font for box ${f.id}`}>
                                                    {FONT_FAMILIES.map((x) => <option key={x.value} value={x.value} style={{ fontFamily: x.css }}>{x.label}</option>)}
                                                </select>
                                                <div className="btn-group btn-group-sm" role="group" aria-label="Bold / italic">
                                                    <button type="button" className={`btn ${f.bold ? 'btn-dark' : 'btn-outline-secondary'}`} style={{ fontWeight: 700, width: 32 }}
                                                        onClick={() => patch(f.id, { bold: !f.bold })} title="Bold" aria-pressed={!!f.bold}>B</button>
                                                    <button type="button" className={`btn ${f.italic ? 'btn-dark' : 'btn-outline-secondary'}`} style={{ fontStyle: 'italic', width: 32, fontFamily: 'Georgia, serif' }}
                                                        onClick={() => patch(f.id, { italic: !f.italic })} title="Italic" aria-pressed={!!f.italic}>I</button>
                                                </div>
                                                <span className="text-truncate" style={{ ...fontCss(f), fontSize: 13 }}>{testOf(f) || 'Sample'}</span>
                                            </div>
                                        )}
                                        {testOn && shows(f) && (
                                            <div className="col-12 d-flex align-items-center gap-2 small">
                                                <span className="text-muted text-nowrap"><i className="fa fa-flask me-1"></i>Test</span>
                                                {f.mode === 'tick' ? (
                                                    <label className="d-flex align-items-center gap-1 mb-0">
                                                        <input type="checkbox" className="form-check-input mt-0" checked={testOf(f) === 'X'}
                                                            onChange={(e) => setTests((t) => ({ ...t, [f.id]: e.target.checked ? 'X' : '' }))} />
                                                        ticked
                                                    </label>
                                                ) : (
                                                    <input
                                                        className="form-control form-control-sm"
                                                        style={{ background: '#f5f9ff' }}
                                                        value={testOf(f)}
                                                        onChange={(e) => setTests((t) => ({ ...t, [f.id]: f.upper ? e.target.value.toUpperCase() : e.target.value }))}
                                                        placeholder="Type a test value (not saved)"
                                                        aria-label={`Test value for box ${f.id}`}
                                                    />
                                                )}
                                                {tests[f.id] !== undefined && (
                                                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setTests((t) => { const n = { ...t }; delete n[f.id]; return n; })}>reset</button>
                                                )}
                                            </div>
                                        )}
                                        {f.mode === 'text' && (
                                            <div className="col-12">
                                                <input
                                                    className="form-control form-control-sm"
                                                    placeholder="Text to write"
                                                    value={f.fixed ?? ''}
                                                    maxLength={500}
                                                    onChange={(e) => patch(f.id, { fixed: e.target.value })}
                                                    aria-label={`Fixed text for value ${f.id}`}
                                                />
                                            </div>
                                        )}
                                        {(f.mode === 'field' || f.mode === 'text') && (
                                            <div className="col-12 d-flex align-items-center gap-2">
                                                <select
                                                    className="form-select form-select-sm"
                                                    style={{ maxWidth: 230 }}
                                                    value={f.format}
                                                    onChange={(e) => patch(f.id, { format: e.target.value })}
                                                    aria-label="Date format"
                                                >
                                                    {DATE_FORMATS.map((d) => <option key={d} value={d}>{d ? `Date: ${dateExample(d)}` : 'Not a date'}</option>)}
                                                </select>
                                                <label className="form-check-label small d-flex align-items-center gap-1 mb-0">
                                                    <input type="checkbox" className="form-check-input mt-0" checked={f.upper} onChange={(e) => patch(f.id, { upper: e.target.checked })} />
                                                    CAPITALS
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {!loading && shown.length === 0 && <p className="text-muted text-center py-4 mb-0">Nothing to do here.</p>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
