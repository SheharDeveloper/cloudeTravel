import { useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import ConfirmDialog from '@/components/ConfirmDialog';
import toast from 'react-hot-toast';
import { buildFilledForm } from '@/lib/filledForm';
import type { PdfFormField } from '@/lib/pdfFormFill';

/** An assigned PDF form that can be shared filled (set up in Forms). */
export interface ShareableForm {
    uid: string;
    name: string;
    file_name: string;
    configured: boolean;
    fields: PdfFormField[];
}

export interface FinalDocumentItem {
    id: number;
    document_name: string;
    file_name: string;
    mime_type: string | null;
    file_size: number | null;
    uploaded_at: string | null;
}

const iconFor = (doc: FinalDocumentItem) => {
    const name = doc.file_name.toLowerCase();
    if (name.endsWith('.pdf')) return { icon: 'fa-file-pdf', color: '#dc3545' };
    if (/\.(jpe?g|png|webp|gif)$/.test(name)) return { icon: 'fa-file-image', color: '#0d6efd' };
    return { icon: 'fa-file-word', color: '#2b579a' };
};

const sizeLabel = (bytes: number | null) => (bytes == null ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Final Document: at the "Final Document" status the superadmin uploads the
 * application's final documents (e.g. the issued visa); the agency and the
 * client view and download them.
 */
export default function FinalDocumentsTab({ applicationUid, documents, canUpload, isFinalStatus, baseUrl, forms = [] }: {
    applicationUid: string;
    // The visa's PDF forms: one can be shared filled for this client (Share a filled form)
    forms?: ShareableForm[];
    documents: FinalDocumentItem[];
    canUpload: boolean;
    // The application is at "Final Document" (uploading is open)
    isFinalStatus: boolean;
    baseUrl: string;
}) {
    const { errors } = usePage().props as unknown as { errors?: Record<string, string> };
    const inputRef = useRef<HTMLInputElement>(null);
    const [docName, setDocName] = useState('');
    const [picked, setPicked] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [removing, setRemoving] = useState<FinalDocumentItem | null>(null);
    const [busyRemove, setBusyRemove] = useState(false);
    const fileUrl = (doc: FinalDocumentItem) => `${baseUrl}/${applicationUid}/final-documents/${doc.id}/file`;

    // ---------- Share a filled form ----------
    const shareable = forms.filter((f) => f.configured);
    const [shareUid, setShareUid] = useState('');
    const [shareName, setShareName] = useState('');
    const [sharing, setSharing] = useState(false);
    const shareForm = shareable.find((f) => f.uid === shareUid) ?? null;

    // The form filled for this client (as the Form tab's Download makes it), saved as a final document
    const share = async () => {
        if (!shareForm) return;
        setSharing(true);
        try {
            const result = await buildFilledForm(applicationUid, shareForm);
            const name = shareName.trim() || shareForm.name;
            const fileName = `${name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '_') || 'Form'}.pdf`;
            const file = new File([result.bytes as BlobPart], fileName, { type: 'application/pdf' });
            router.post(`${baseUrl}/${applicationUid}/final-documents`, { document_name: name, file }, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShareUid('');
                    setShareName('');
                    if (result.missing.length) toast(`Shared. Left blank (no value yet): ${result.missing.slice(0, 5).join(', ')}`, { icon: '⚠️', duration: 7000 });
                },
                onFinish: () => setSharing(false),
            });
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'The form could not be filled.');
            setSharing(false);
        }
    };

    const upload = () => {
        if (!picked || !docName.trim()) return;
        setUploading(true);
        router.post(`${baseUrl}/${applicationUid}/final-documents`, { document_name: docName.trim(), file: picked }, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setDocName('');
                setPicked(null);
                if (inputRef.current) inputRef.current.value = '';
            },
            onFinish: () => setUploading(false),
        });
    };

    const remove = () => {
        if (!removing) return;
        setBusyRemove(true);
        router.delete(`${baseUrl}/${applicationUid}/final-documents/${removing.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setBusyRemove(false);
                setRemoving(null);
            },
        });
    };

    const nameError = errors?.document_name;
    const fileError = errors?.file;

    return (
        <div className="card" style={{ height: 'auto' }}>
            <ConfirmDialog
                isOpen={!!removing}
                title="Remove final document?"
                message={removing ? `"${removing.document_name}" will be removed from this application and from the client's Documents.` : ''}
                confirmText="Remove"
                loadingText="Removing..."
                isLoading={busyRemove}
                onConfirm={remove}
                onCancel={() => setRemoving(null)}
            />
            <div className="card-header">
                <h6 className="card-title mb-0"><i className="fas fa-award me-2 text-success"></i>Final Document</h6>
                <small className="text-muted">The application's final documents (e.g. the issued visa){canUpload ? '' : ', ready to view and download'}.</small>
            </div>
            <div className="card-body">
                {/* Superadmin: upload, at the "Final Document" status */}
                {canUpload && (
                    isFinalStatus ? (
                        <div className="border rounded p-3 mb-4" style={{ background: '#f8f9fc' }}>
                            <h6 className="fw-semibold mb-3">Upload final document</h6>
                            <div className="row g-3 align-items-start">
                                <div className="col-md-4">
                                    <label className="form-label" htmlFor="final-doc-name">Document Name <span className="text-danger">*</span></label>
                                    <input
                                        id="final-doc-name"
                                        type="text"
                                        maxLength={150}
                                        className={`form-control ${nameError ? 'is-invalid' : ''}`}
                                        placeholder="e.g. Issued Visa"
                                        value={docName}
                                        onChange={(e) => setDocName(e.target.value)}
                                    />
                                    {nameError && <div className="invalid-feedback d-block">{nameError}</div>}
                                </div>
                                <div className="col-md-5">
                                    <label className="form-label" htmlFor="final-doc-file">File <span className="text-danger">*</span></label>
                                    <input
                                        id="final-doc-file"
                                        ref={inputRef}
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                        className={`form-control ${fileError ? 'is-invalid' : ''}`}
                                        onChange={(e) => setPicked(e.target.files?.[0] ?? null)}
                                    />
                                    {fileError && <div className="invalid-feedback d-block">{fileError}</div>}
                                </div>
                                <div className="col-md-3">
                                    <label className="form-label d-none d-md-block">&nbsp;</label>
                                    <button type="button" className="btn btn-success w-100" onClick={upload} disabled={!picked || !docName.trim() || uploading}>
                                        <i className="fa fa-upload me-1"></i>{uploading ? 'Uploading...' : 'Upload'}
                                    </button>
                                </div>
                            </div>
                            <small className="text-muted d-block mt-2">PDF, image or Word, up to 20 MB. A copy also goes in the client's Documents.</small>

                            {/* Or: one of the visa's forms, filled with this client's details */}
                            {shareable.length > 0 && (
                                <div className="border-top mt-3 pt-3">
                                    <h6 className="fw-semibold mb-3"><i className="fa fa-file-signature me-2 text-primary"></i>Share a filled form</h6>
                                    <div className="row g-3 align-items-end">
                                        <div className="col-md-4">
                                            <label className="form-label" htmlFor="share-form">Form</label>
                                            <select id="share-form" className="form-select" value={shareUid}
                                                onChange={(e) => { setShareUid(e.target.value); setShareName(shareable.find((f) => f.uid === e.target.value)?.name ?? ''); }}>
                                                <option value="">Choose a form…</option>
                                                {shareable.map((f) => <option key={f.uid} value={f.uid}>{f.name}</option>)}
                                            </select>
                                        </div>
                                        <div className="col-md-5">
                                            <label className="form-label" htmlFor="share-name">Document Name</label>
                                            <input id="share-name" type="text" maxLength={150} className="form-control" placeholder="The form's name"
                                                value={shareName} onChange={(e) => setShareName(e.target.value)} disabled={!shareForm} />
                                        </div>
                                        <div className="col-md-3">
                                            <button type="button" className="btn btn-primary w-100" onClick={share} disabled={!shareForm || sharing}>
                                                <i className={`fa ${sharing ? 'fa-spinner fa-spin' : 'fa-share-square'} me-1`}></i>{sharing ? 'Sharing…' : 'Share'}
                                            </button>
                                        </div>
                                    </div>
                                    <small className="text-muted d-block mt-2">
                                        Filled with this client's details and the changes saved in the Form tab (Edit), like its Download. It becomes a final document, with a copy in the client's Documents.
                                    </small>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="alert alert-info py-2">
                            <i className="fa fa-info-circle me-1"></i>Set the application to <strong>Approved</strong> (or <strong>Final Document</strong>) in <strong>Processing</strong> to upload the final documents.
                        </div>
                    )
                )}

                {documents.length > 0 ? (
                    <ul className="list-group">
                        {documents.map((doc) => {
                            const meta = iconFor(doc);
                            return (
                                <li key={doc.id} className="list-group-item d-flex align-items-center justify-content-between gap-2 flex-wrap">
                                    <div className="d-flex align-items-center gap-3">
                                        <i className={`fa ${meta.icon} fa-lg`} style={{ color: meta.color }}></i>
                                        <div>
                                            <div className="fw-semibold">{doc.document_name}</div>
                                            <small className="text-muted">
                                                <i className="fa fa-paperclip me-1"></i>{doc.file_name} · {sizeLabel(doc.file_size)}
                                                {doc.uploaded_at && <> · Uploaded {new Date(doc.uploaded_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
                                            </small>
                                        </div>
                                    </div>
                                    <div className="d-flex gap-2">
                                        <a href={fileUrl(doc)} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                                            <i className="fa fa-eye me-1"></i>View
                                        </a>
                                        <a href={fileUrl(doc)} download={doc.file_name} className="btn btn-sm btn-primary">
                                            <i className="fa fa-download me-1"></i>Download
                                        </a>
                                        {canUpload && (
                                            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRemoving(doc)} title="Remove">
                                                <i className="fa fa-trash"></i>
                                            </button>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <div className="text-center text-muted py-4">
                        <i className="fas fa-award d-block mb-2" style={{ fontSize: 30 }}></i>
                        No final document yet
                    </div>
                )}
            </div>
        </div>
    );
}
