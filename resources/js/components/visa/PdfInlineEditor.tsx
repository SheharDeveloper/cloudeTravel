import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { FONT_FAMILIES, fittedSize, fontCss, imageBoxFor, openPdf, roomOf, shownValue, valueFor, type CustomText, type FontFamily, type FormEdits, type PdfFormField } from '@/lib/pdfFormFill';

const SCALE = 1.5;

export interface InlineEditorForm {
    uid: string;
    name: string;
    fields: PdfFormField[];
    edits: FormEdits;
    custom: CustomText[];
}

/**
 * Form tab → Edit: the PDF page itself, with a box over every set-up value to
 * type in, plus "Add text" to write anything anywhere on the page. A sidebar
 * lists them all. Saved for this application's copy of the form only — the
 * application's answers and other applications don't change.
 */
export default function PdfInlineEditor({ form, applicationUid, values, images = {}, onClose, onSaved }: {
    form: InlineEditorForm;
    applicationUid: string;
    values: Record<string, string>; // the client data (what a box shows without an edit)
    images?: Record<string, string>; // uploaded images by client detail (image boxes)
    onClose: () => void;
    onSaved: (edits: FormEdits, custom: CustomText[], then: 'none' | 'view' | 'download') => void;
}) {
    const [edits, setEdits] = useState<FormEdits>({ ...form.edits });
    const [custom, setCustom] = useState<CustomText[]>(form.custom.map((c) => ({ ...c })));
    const [pages, setPages] = useState<{ width: number; height: number; transform: number[] }[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [adding, setAdding] = useState(false);
    const [textSize, setTextSize] = useState(10);
    const [focusId, setFocusId] = useState<string | null>(null);
    const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
    const drag = useRef<{ id: string; startX: number; startY: number; x: number; y: number } | null>(null);

    // Draw the form's pages
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/admin/pdf-forms/${form.uid}/file`, { credentials: 'same-origin' });
                if (!res.ok) throw new Error('The form PDF could not be loaded.');
                const doc = await openPdf(await res.arrayBuffer());
                const info = [];
                for (let p = 1; p <= doc.numPages; p++) {
                    const vp = (await doc.getPage(p)).getViewport({ scale: SCALE });
                    info.push({ width: vp.width, height: vp.height, transform: vp.transform as number[] });
                }
                if (cancelled) return;
                setPages(info);
                requestAnimationFrame(async () => {
                    for (let p = 1; p <= doc.numPages; p++) {
                        const canvas = canvasRefs.current[p - 1];
                        if (!canvas) continue;
                        const page = await doc.getPage(p);
                        const vp = page.getViewport({ scale: SCALE });
                        canvas.width = vp.width;
                        canvas.height = vp.height;
                        await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
                    }
                });
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'The form could not be opened.');
                onClose();
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [form.uid]);

    // Focus a box (page) / its row (sidebar) when chosen
    useEffect(() => {
        if (!focusId) return;
        const el = document.getElementById(`pdf-box-${focusId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (el as HTMLInputElement | null)?.focus?.();
    }, [focusId]);

    // ---------- set-up boxes ----------
    const defaultOf = (f: PdfFormField) => valueFor(f, values) ?? f.text;
    const isEdited = (f: PdfFormField) => edits[String(f.id)] !== undefined;
    const setValue = (f: PdfFormField, value: string) => {
        setEdits((prev) => {
            const next = { ...prev };
            if (value === defaultOf(f)) delete next[String(f.id)];
            else next[String(f.id)] = value;
            return next;
        });
    };

    // Page point ⇄ drawn pixels
    const toPx = (page: number, x: number, y: number) => {
        const t = pages[page - 1].transform;
        return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
    };
    const toPdf = (page: number, px: number, py: number) => {
        const [a, b, c, d, e, f] = pages[page - 1].transform;
        const det = a * d - b * c;
        return [(d * (px - e) - c * (py - f)) / det, (-b * (px - e) + a * (py - f)) / det];
    };

    // A set-up box's place on the drawn page: one line high; a kept, unedited
    // value only as wide as itself, a value that changes as wide as its print room
    const boxOf = (f: PdfFormField) => {
        if (!pages[f.page - 1]) return null;
        if (f.mode === 'image') {
            // An image box: x, y is its bottom-left corner, w × h its size
            const [ix1, iy1] = toPx(f.page, f.x, f.y + f.h);
            const [ix2, iy2] = toPx(f.page, f.x + f.w, f.y);
            return { left: Math.min(ix1, ix2), top: Math.min(iy1, iy2), width: Math.abs(ix2 - ix1), height: Math.abs(iy2 - iy1) };
        }
        const width = f.mode === 'tick' ? Math.max(f.w, f.size) + 2
            : f.mode === 'keep' && !isEdited(f) && !f.placed ? f.w + 3
                : roomOf(f);
        const [x1, y1] = toPx(f.page, f.x - 1, f.y + f.size * 0.82);
        const [x2, y2] = toPx(f.page, f.x - 1 + width, f.y - f.size * 0.2);
        return { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    };

    // ---------- added texts ----------
    const place = (page: number) => (e: React.MouseEvent<HTMLDivElement>) => {
        if (!adding || e.target !== e.currentTarget && !(e.target as HTMLElement).matches('canvas')) return;
        const r = e.currentTarget.getBoundingClientRect();
        // The click is the middle of the text's height: its baseline is a little lower
        const [x, y] = toPdf(page, e.clientX - r.left, e.clientY - r.top);
        const id = `c${Date.now().toString(36)}`;
        setCustom((prev) => [...prev, { id, page, x, y: y - textSize * 0.35, size: textSize, text: '' }]);
        setAdding(false);
        setFocusId(id);
    };
    const patchCustom = (id: string, change: Partial<CustomText>) => setCustom((prev) => prev.map((c) => (c.id === id ? { ...c, ...change } : c)));
    const removeCustom = (id: string) => setCustom((prev) => prev.filter((c) => c.id !== id));
    const customBox = (c: CustomText) => {
        if (!pages[c.page - 1]) return null;
        const [x, y] = toPx(c.page, c.x - 1, c.y + c.size * 0.82);
        const width = Math.max(90, (c.text.length + 2) * c.size * 0.56 * SCALE);
        return { left: x, top: y, width, height: c.size * 1.05 * SCALE };
    };
    const startDrag = (c: CustomText) => (e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { id: c.id, startX: e.clientX, startY: e.clientY, x: c.x, y: c.y };
    };
    const onDrag = (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d) return;
        // Pixels → points (PDF y goes up)
        patchCustom(d.id, { x: d.x + (e.clientX - d.startX) / SCALE, y: d.y - (e.clientY - d.startY) / SCALE });
    };

    const editedCount = form.fields.filter(isEdited).length;
    const addedCount = custom.filter((c) => c.text.trim()).length;
    const changes = editedCount + addedCount;

    const save = async (then: 'none' | 'view' | 'download') => {
        setSaving(true);
        try {
            const res = await axios.put(`/admin/visa-applications/${applicationUid}/pdf-forms/${form.uid}/edits`, {
                values: edits,
                custom: custom.filter((c) => c.text.trim()),
            });
            toast.success(changes ? `Saved ${changes} change${changes === 1 ? '' : 's'} for this application's form.` : 'Back to the client data.');
            onSaved(res.data.edits ?? {}, res.data.custom ?? [], then);
        } catch {
            toast.error('The changes could not be saved.');
        } finally {
            setSaving(false);
        }
    };

    const fieldName = (f: PdfFormField) => f.label || (f.placed ? `Box ${f.id}` : f.text);

    return (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} role="dialog" aria-modal="true">
            <div className="modal-dialog modal-fullscreen">
                <div className="modal-content">
                    <div className="modal-header py-2 flex-wrap gap-2">
                        <h5 className="modal-title me-auto"><i className="fa fa-edit me-2 text-primary"></i>{form.name}</h5>
                        <small className="text-muted">Only <strong>this application's</strong> PDF changes — its answers stay as they are.</small>
                        <button type="button" className="btn-close ms-2" onClick={onClose} disabled={saving} aria-label="Close"></button>
                    </div>

                    <div className="modal-body p-0 d-flex" style={{ minHeight: 0 }}>
                        {/* The page */}
                        <div className="flex-grow-1 p-3" style={{ overflow: 'auto', background: '#eef0f3' }} onPointerMove={onDrag} onPointerUp={() => { drag.current = null; }}>
                            {loading && <div className="text-center py-5 text-muted"><i className="fa fa-spinner fa-spin me-2"></i>Opening the form…</div>}
                            {pages.map((p, i) => (
                                <div
                                    key={i}
                                    className="position-relative mx-auto mb-3 shadow"
                                    style={{ width: p.width, height: p.height, background: '#fff', cursor: adding ? 'crosshair' : 'default' }}
                                    onClick={place(i + 1)}
                                >
                                    <canvas ref={(el) => { canvasRefs.current[i] = el; }} style={{ position: 'absolute', inset: 0 }} />

                                    {form.fields.filter((f) => f.page === i + 1).map((f) => {
                                        // A box linked to an uploaded image shows the picture
                                        const imgBox = imageBoxFor(f, images);
                                        const box = boxOf(imgBox ?? f);
                                        if (!box) return null;
                                        const value = shownValue(f, values, edits);
                                        const changed = isEdited(f);
                                        const title = `${fieldName(f)}${changed ? ' — edited (double-click to undo)' : ''}`;
                                        if (imgBox || f.mode === 'image') {
                                            const src = f.source ? images[f.source] : undefined;
                                            return (
                                                <div key={f.id} className="position-absolute d-flex align-items-center justify-content-center" title={`${fieldName(f)} — the client's uploaded image`}
                                                    style={{ ...box, outline: '1px dashed #d63384', background: src ? 'transparent' : 'rgba(214,51,132,0.08)' }}>
                                                    {src
                                                        ? <img src={src} alt={fieldName(f)} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                                                        : <small className="text-center px-1" style={{ color: '#d63384' }}><i className="fa fa-image d-block mb-1"></i>No image uploaded</small>}
                                                </div>
                                            );
                                        }
                                        if (f.mode === 'tick') {
                                            return (
                                                <label key={f.id} className="position-absolute d-flex align-items-center justify-content-center m-0" title={title}
                                                    style={{ ...box, outline: `1px dashed ${changed ? '#fd7e14' : '#6f42c1'}`, background: changed ? '#fff3cd' : 'transparent', cursor: 'pointer' }}>
                                                    <input id={`pdf-box-${f.id}`} type="checkbox" className="form-check-input m-0" checked={value === 'X'}
                                                        onChange={(e) => setValue(f, e.target.checked ? 'X' : '')} aria-label={fieldName(f)} />
                                                </label>
                                            );
                                        }
                                        return (
                                            <input
                                                key={f.id}
                                                id={`pdf-box-${f.id}`}
                                                type="text"
                                                value={value}
                                                title={title}
                                                aria-label={fieldName(f)}
                                                onChange={(e) => setValue(f, f.upper ? e.target.value.toUpperCase() : e.target.value)}
                                                onDoubleClick={() => changed && setValue(f, defaultOf(f))}
                                                className="position-absolute"
                                                style={{
                                                    ...box,
                                                    padding: '0 1px',
                                                    border: 'none',
                                                    outline: `1px dashed ${changed ? '#fd7e14' : f.mode === 'keep' ? '#ced4da' : '#198754'}`,
                                                    // Covers the sample's value (a blank form's dotted lines stay visible)
                                                    background: changed ? '#fff3cd' : f.placed ? 'rgba(255,255,255,0.55)' : '#fff',
                                                    ...fontCss(f),
                                                    // The size it prints at (smaller when too wide for its room)
                                                    fontSize: fittedSize(f, value) * SCALE * 0.95,
                                                    lineHeight: 1,
                                                    color: '#000',
                                                }}
                                            />
                                        );
                                    })}

                                    {/* Added texts: drag the grip to move, × to remove */}
                                    {custom.filter((c) => c.page === i + 1).map((c) => {
                                        const box = customBox(c);
                                        if (!box) return null;
                                        return (
                                            <div key={c.id} className="position-absolute d-flex align-items-stretch" style={{ left: box.left - 14, top: box.top, height: box.height }}>
                                                <span
                                                    onPointerDown={startDrag(c)}
                                                    title="Drag to move"
                                                    className="d-flex align-items-center justify-content-center text-white"
                                                    style={{ width: 14, background: '#0d6efd', cursor: 'move', fontSize: 9, touchAction: 'none', borderRadius: '3px 0 0 3px' }}
                                                >
                                                    <i className="fa fa-grip-vertical"></i>
                                                </span>
                                                <input
                                                    id={`pdf-box-${c.id}`}
                                                    type="text"
                                                    value={c.text}
                                                    placeholder="Type here"
                                                    aria-label="Added text"
                                                    onChange={(e) => patchCustom(c.id, { text: e.target.value })}
                                                    style={{
                                                        width: box.width,
                                                        padding: '0 2px',
                                                        border: 'none',
                                                        outline: '1px dashed #0d6efd',
                                                        background: 'rgba(219,234,254,0.75)',
                                                        ...fontCss(c),
                                                        fontSize: c.size * SCALE * 0.95,
                                                        lineHeight: 1,
                                                        color: '#000',
                                                    }}
                                                />
                                                <button type="button" onClick={() => removeCustom(c.id)} title="Remove this text"
                                                    className="border-0 text-white" style={{ width: 14, background: '#dc3545', fontSize: 9, padding: 0, borderRadius: '0 3px 3px 0' }}>
                                                    ×
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>

                        {/* Sidebar: every box and added text */}
                        <div className="border-start bg-white d-flex flex-column" style={{ width: 340, flexShrink: 0 }}>
                            <div className="p-3 border-bottom">
                                <button
                                    type="button"
                                    className={`btn btn-sm w-100 ${adding ? 'btn-primary' : 'btn-outline-primary'}`}
                                    onClick={() => setAdding((v) => !v)}
                                    disabled={loading}
                                >
                                    <i className={`fa ${adding ? 'fa-mouse-pointer' : 'fa-plus'} me-1`}></i>
                                    {adding ? 'Now click on the page…' : 'Add text anywhere'}
                                </button>
                                <div className="d-flex align-items-center gap-2 mt-2 small text-muted">
                                    New text size
                                    <input type="number" min={5} max={30} step={0.5} className="form-control form-control-sm" style={{ width: 70 }}
                                        value={textSize} onChange={(e) => setTextSize(Math.min(30, Math.max(5, Number(e.target.value) || 10)))} />
                                </div>
                            </div>
                            <div style={{ overflow: 'auto' }} className="flex-grow-1">
                                {custom.length > 0 && (
                                    <>
                                        <div className="px-3 pt-3 pb-1 small fw-semibold text-primary">Added for this application ({custom.length})</div>
                                        {custom.map((c) => (
                                            <div key={c.id} className="px-3 py-1 border-bottom">
                                            <div className="d-flex align-items-center gap-2">
                                                <input className="form-control form-control-sm" value={c.text} placeholder="Type here"
                                                    onChange={(e) => patchCustom(c.id, { text: e.target.value })} onFocus={() => setFocusId(c.id)} aria-label="Added text" />
                                                <input type="number" min={5} max={30} step={0.5} className="form-control form-control-sm" style={{ width: 62 }} title="Text size"
                                                    value={c.size} onChange={(e) => patchCustom(c.id, { size: Math.min(30, Math.max(5, Number(e.target.value) || 10)) })} />
                                                <button type="button" className="btn btn-link btn-sm p-0 text-danger" onClick={() => removeCustom(c.id)} title="Remove">
                                                    <i className="fa fa-trash"></i>
                                                </button>
                                            </div>
                                            {/* Its text style: font, bold, italic */}
                                            <div className="d-flex align-items-center gap-2 mt-1">
                                                <select className="form-select form-select-sm" style={{ width: 120 }} value={c.font ?? 'helvetica'}
                                                    onChange={(e) => patchCustom(c.id, { font: e.target.value as FontFamily })} aria-label="Font">
                                                    {FONT_FAMILIES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                                                </select>
                                                <div className="btn-group btn-group-sm">
                                                    <button type="button" className={`btn ${c.bold ? 'btn-dark' : 'btn-outline-secondary'}`} style={{ fontWeight: 700, width: 30 }}
                                                        onClick={() => patchCustom(c.id, { bold: !c.bold })} title="Bold" aria-pressed={!!c.bold}>B</button>
                                                    <button type="button" className={`btn ${c.italic ? 'btn-dark' : 'btn-outline-secondary'}`} style={{ fontStyle: 'italic', width: 30, fontFamily: 'Georgia, serif' }}
                                                        onClick={() => patchCustom(c.id, { italic: !c.italic })} title="Italic" aria-pressed={!!c.italic}>I</button>
                                                </div>
                                                <span className="small text-truncate" style={{ ...fontCss(c) }}>{c.text || 'Sample'}</span>
                                            </div>
                                            </div>
                                        ))}
                                    </>
                                )}
                                <div className="px-3 pt-3 pb-1 small fw-semibold text-muted">On the form ({form.fields.length})</div>
                                {form.fields.map((f) => {
                                    const value = shownValue(f, values, edits);
                                    const changed = isEdited(f);
                                    return (
                                        <div key={f.id} className="px-3 py-1" style={{ background: changed ? '#fff8e1' : undefined }}>
                                            <label className="small text-muted mb-0 d-flex align-items-center gap-1" htmlFor={`pdf-side-${f.id}`}>
                                                <span className="text-truncate">{fieldName(f)}</span>
                                                {changed && (
                                                    <button type="button" className="btn btn-link btn-sm p-0 ms-auto small" onClick={() => setValue(f, defaultOf(f))} title="Back to the client data">
                                                        undo
                                                    </button>
                                                )}
                                            </label>
                                            {f.mode === 'image' || imageBoxFor(f, images) ? (
                                                <small className="d-block" style={{ color: '#d63384' }}>
                                                    <i className="fa fa-image me-1"></i>{f.source && images[f.source] ? "The client's uploaded image" : 'No image uploaded yet'}
                                                </small>
                                            ) : f.mode === 'tick' ? (
                                                <div className="form-check">
                                                    <input id={`pdf-side-${f.id}`} type="checkbox" className="form-check-input" checked={value === 'X'}
                                                        onChange={(e) => setValue(f, e.target.checked ? 'X' : '')} onFocus={() => setFocusId(String(f.id))} />
                                                    <label className="form-check-label small" htmlFor={`pdf-side-${f.id}`}>Ticked</label>
                                                </div>
                                            ) : (
                                                <input id={`pdf-side-${f.id}`} className="form-control form-control-sm" value={value}
                                                    onChange={(e) => setValue(f, f.upper ? e.target.value.toUpperCase() : e.target.value)}
                                                    onFocus={() => setFocusId(String(f.id))} />
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="modal-footer py-2">
                        <small className="text-muted me-auto">
                            {changes
                                ? <><span className="badge bg-warning text-dark me-1">{editedCount}</span>edited · <span className="badge bg-primary me-1">{addedCount}</span>added</>
                                : 'No changes: the form shows the client data.'}
                        </small>
                        {changes > 0 && (
                            <button type="button" className="btn btn-outline-secondary" onClick={() => { setEdits({}); setCustom([]); }} disabled={saving}>
                                <i className="fa fa-undo me-1"></i>Reset all
                            </button>
                        )}
                        <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancel</button>
                        <button type="button" className="btn btn-outline-primary" onClick={() => save('view')} disabled={saving || loading}>
                            <i className="fa fa-eye me-1"></i>Save &amp; View
                        </button>
                        <button type="button" className="btn btn-outline-primary" onClick={() => save('download')} disabled={saving || loading}>
                            <i className="fa fa-download me-1"></i>Save &amp; Download
                        </button>
                        <button type="button" className="btn btn-primary" onClick={() => save('none')} disabled={saving || loading}>
                            <i className={`fa ${saving ? 'fa-spinner fa-spin' : 'fa-save'} me-1`}></i>{saving ? 'Saving…' : 'Save'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
