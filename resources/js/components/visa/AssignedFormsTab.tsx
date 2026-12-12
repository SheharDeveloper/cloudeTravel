import { useRef, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { fillPdf, openOrSave, type CustomText, type FormEdits, type PdfFormField } from '@/lib/pdfFormFill';
import PdfInlineEditor from './PdfInlineEditor';

export interface AssignedPdfForm {
    uid: string;
    name: string;
    description: string | null;
    file_name: string;
    file_size: number | null;
    updated_at: string | null;
    // Set up (Forms → Set up fields), so it can be filled for this client
    configured: boolean;
    fields: PdfFormField[];
    // Edit: box id => text typed on this application's copy (overrides the client data)
    edits: FormEdits;
    // Edit → Add text: texts placed anywhere on this application's copy
    custom: CustomText[];
}

const sizeLabel = (bytes: number | null) =>
    bytes == null ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Visa application → Form: the PDF forms assigned to this application's visa.
 * View / Download give the form filled with this client's details (same page,
 * the sample's values replaced). Edit lets you type on the page for this
 * application's copy only. "Original" opens the uploaded sample.
 */
export default function AssignedFormsTab({ forms, applicationUid, applicantName, visaUid, canAssign }: {
    forms: AssignedPdfForm[];
    applicationUid: string;
    applicantName: string;
    visaUid?: string | null;
    canAssign: boolean;
}) {
    const [busy, setBusy] = useState<string | null>(null);
    const [values, setValues] = useState<Record<string, string> | null>(null);
    // Uploaded images by client detail (e.g. the photo), for image boxes
    const [images, setImages] = useState<Record<string, string>>({});
    const imagesRef = useRef<Record<string, string>>({});
    // Each form's edits for this application (kept up to date after saving)
    const [edits, setEdits] = useState<Record<string, FormEdits>>(() => Object.fromEntries(forms.map((f) => [f.uid, { ...(f.edits ?? {}) }])));
    const [custom, setCustom] = useState<Record<string, CustomText[]>>(() => Object.fromEntries(forms.map((f) => [f.uid, [...(f.custom ?? [])]])));
    const [editing, setEditing] = useState<AssignedPdfForm | null>(null);
    const originalUrl = (form: AssignedPdfForm) => `/admin/pdf-forms/${form.uid}/file`;

    // The client's details (fetched once)
    const clientValues = async () => {
        if (values) return values;
        const res = await axios.get(`/admin/visa-applications/${applicationUid}/form-values`);
        setValues(res.data.values);
        setImages(res.data.images ?? {});
        imagesRef.current = res.data.images ?? {};
        return res.data.values as Record<string, string>;
    };

    const filled = async (form: AssignedPdfForm, mode: 'view' | 'download', formEdits?: FormEdits, formCustom?: CustomText[]) => {
        setBusy(`${form.uid}-${mode}`);
        try {
            const data = await clientValues();
            const pdf = await fetch(originalUrl(form), { credentials: 'same-origin' });
            if (!pdf.ok) throw new Error('The form PDF could not be loaded.');
            const result = await fillPdf(await pdf.arrayBuffer(), form.fields, data, formEdits ?? edits[form.uid] ?? {}, formCustom ?? custom[form.uid] ?? [], imagesRef.current);

            const base = form.file_name.replace(/\.pdf$/i, '');
            const who = applicantName.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '_');
            openOrSave(result.bytes, `${base}${who ? `_${who}` : ''}.pdf`, mode);

            if (result.missing.length) {
                toast(`No value yet for: ${result.missing.slice(0, 6).join(', ')}${result.missing.length > 6 ? ` +${result.missing.length - 6} more` : ''}. Left blank.`, { icon: '⚠️', duration: 7000 });
            }
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'The form could not be filled.');
        } finally {
            setBusy(null);
        }
    };

    const openEditor = async (form: AssignedPdfForm) => {
        setBusy(`${form.uid}-edit`);
        try {
            await clientValues();
            setEditing(form);
        } catch {
            toast.error("The client's details could not be loaded.");
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className="card" style={{ height: 'auto' }}>
            {editing && values && (
                <PdfInlineEditor
                    form={{ uid: editing.uid, name: editing.name, fields: editing.fields, edits: edits[editing.uid] ?? {}, custom: custom[editing.uid] ?? [] }}
                    applicationUid={applicationUid}
                    values={values}
                    images={images}
                    onClose={() => setEditing(null)}
                    onSaved={(saved, savedCustom, then) => {
                        const form = editing;
                        setEdits((prev) => ({ ...prev, [form.uid]: saved }));
                        setCustom((prev) => ({ ...prev, [form.uid]: savedCustom }));
                        setEditing(null);
                        if (then !== 'none') filled(form, then, saved, savedCustom);
                    }}
                />
            )}
            <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                    <h6 className="card-title mb-0"><i className="fas fa-file-alt me-2 text-primary"></i>Form</h6>
                    <small className="text-muted">The forms assigned to this visa, filled with {applicantName ? <strong>{applicantName}</strong> : 'this client'}'s details.</small>
                </div>
                {canAssign && visaUid && (
                    <a href={`/admin/visa-services/${visaUid}`} className="btn btn-sm btn-outline-primary">
                        <i className="fa fa-cog me-1"></i>Assign forms
                    </a>
                )}
            </div>
            <div className="card-body">
                {forms.length === 0 ? (
                    <div className="text-center text-muted py-5">
                        <i className="fas fa-file-pdf d-block mb-2" style={{ fontSize: 40, color: '#ccc' }}></i>
                        No form is assigned to this visa yet.
                        {canAssign && <div className="small mt-1">Assign them on the visa's page → <strong>Assign Form</strong>.</div>}
                    </div>
                ) : (
                    <div className="row g-3">
                        {forms.map((form, i) => {
                            const editedCount = Object.keys(edits[form.uid] ?? {}).length + (custom[form.uid]?.length ?? 0);
                            return (
                                <div className="col-md-6 col-xl-4" key={form.uid}>
                                    <div className="border rounded p-3 h-100 d-flex flex-column">
                                        <div className="d-flex align-items-start gap-3 mb-2">
                                            <div className="bg-danger bg-opacity-10 rounded d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 44, height: 44 }}>
                                                <i className="fa fa-file-pdf fa-lg text-danger"></i>
                                            </div>
                                            <div className="flex-grow-1" style={{ minWidth: 0 }}>
                                                <div className="fw-semibold">{i + 1}. {form.name}</div>
                                                <small className="text-muted d-block text-truncate" title={form.file_name}>
                                                    {form.file_name} · {sizeLabel(form.file_size)}
                                                </small>
                                            </div>
                                        </div>
                                        {form.description && <p className="small text-muted mb-2">{form.description}</p>}
                                        {editedCount > 0 && (
                                            <div className="small mb-2">
                                                <span className="badge bg-warning text-dark"><i className="fa fa-pen me-1"></i>{editedCount} change{editedCount === 1 ? '' : 's'} for this application</span>
                                            </div>
                                        )}

                                        {form.configured ? (
                                            <div className="d-flex flex-wrap gap-2 mt-auto">
                                                <button type="button" className="btn btn-sm btn-outline-success" disabled={!!busy} onClick={() => openEditor(form)}
                                                    title="Type on this application's copy of the form (its answers don't change)">
                                                    <i className={`fa ${busy === `${form.uid}-edit` ? 'fa-spinner fa-spin' : 'fa-edit'} me-1`}></i>Edit
                                                </button>
                                                <button type="button" className="btn btn-sm btn-outline-primary" disabled={!!busy} onClick={() => filled(form, 'view')}>
                                                    <i className={`fa ${busy === `${form.uid}-view` ? 'fa-spinner fa-spin' : 'fa-eye'} me-1`}></i>View
                                                </button>
                                                <button type="button" className="btn btn-sm btn-primary" disabled={!!busy} onClick={() => filled(form, 'download')}>
                                                    <i className={`fa ${busy === `${form.uid}-download` ? 'fa-spinner fa-spin' : 'fa-download'} me-1`}></i>Download
                                                </button>
                                                <a href={originalUrl(form)} target="_blank" rel="noreferrer" className="btn btn-sm btn-link text-muted" title="The uploaded sample, unchanged">
                                                    Original
                                                </a>
                                            </div>
                                        ) : (
                                            <div className="mt-auto">
                                                <div className="alert alert-warning py-1 px-2 small mb-2">
                                                    <i className="fa fa-exclamation-triangle me-1"></i>
                                                    Not set up yet, so it can't be filled with the client's details.
                                                </div>
                                                <div className="d-flex flex-wrap gap-2">
                                                    {canAssign && (
                                                        <a href={`/admin/pdf-forms/${form.uid}/setup`} className="btn btn-sm btn-success">
                                                            <i className="fa fa-sliders-h me-1"></i>Set up fields
                                                        </a>
                                                    )}
                                                    <a href={originalUrl(form)} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary">
                                                        <i className="fa fa-eye me-1"></i>Original
                                                    </a>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
