import { useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import ConfirmDialog from '@/components/ConfirmDialog';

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
export default function FinalDocumentsTab({ applicationUid, documents, canUpload, isFinalStatus, baseUrl }: {
    applicationUid: string;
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
                        </div>
                    ) : (
                        <div className="alert alert-info py-2">
                            <i className="fa fa-info-circle me-1"></i>Set the application to <strong>Final Document</strong> in <strong>Processing</strong> to upload the final documents.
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
