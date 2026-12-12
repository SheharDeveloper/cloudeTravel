import { router, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';

type PdfFormItem = {
    uid: string;
    name: string;
    description: string | null;
    file_name: string;
    file_size: number | null;
    // Set up fields: values that change for a client (null = not set up yet)
    fields_set: number | null;
    visas_count: number;
    visas: { uid: string; name: string }[];
    created_at: string | null;
};

type Abilities = { view: boolean; create: boolean; edit: boolean; delete: boolean };

const sizeLabel = (bytes: number | null) =>
    bytes == null ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const fileUrl = (form: PdfFormItem) => `/admin/pdf-forms/${form.uid}/file`;

/** Forms: upload PDF forms (e.g. a declaration) and see which visas use them. */
export default function PdfFormsIndex() {
    const { forms, can, errors } = usePage().props as unknown as {
        forms: PdfFormItem[];
        can: Abilities;
        errors: Record<string, string>;
    };

    // Add / edit (left card)
    const [editing, setEditing] = useState<PdfFormItem | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [processing, setProcessing] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const [search, setSearch] = useState('');
    const [deleting, setDeleting] = useState<PdfFormItem | null>(null);
    const [busyDelete, setBusyDelete] = useState(false);

    const showForm = editing ? can.edit : can.create;

    const reset = () => {
        setEditing(null);
        setName('');
        setDescription('');
        setFile(null);
        if (fileRef.current) fileRef.current.value = '';
    };

    const startEdit = (form: PdfFormItem) => {
        setEditing(form);
        setName(form.name);
        setDescription(form.description ?? '');
        setFile(null);
        if (fileRef.current) fileRef.current.value = '';
    };

    const submit = () => {
        if (!name.trim() || (!editing && !file)) return;
        setProcessing(true);
        const data: Record<string, string | File> = { name: name.trim(), description: description.trim() };
        if (file) data.file = file;
        router.post(editing ? `/admin/pdf-forms/${editing.uid}` : '/admin/pdf-forms', data, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => reset(),
            onFinish: () => setProcessing(false),
        });
    };

    const remove = () => {
        if (!deleting) return;
        setBusyDelete(true);
        router.delete(`/admin/pdf-forms/${deleting.uid}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (editing?.uid === deleting.uid) reset();
            },
            onFinish: () => {
                setBusyDelete(false);
                setDeleting(null);
            },
        });
    };

    const term = search.trim().toLowerCase();
    const shown = forms.filter((f) =>
        !term
        || f.name.toLowerCase().includes(term)
        || f.file_name.toLowerCase().includes(term)
        || f.visas.some((v) => (v.name || '').toLowerCase().includes(term)),
    );

    return (
        <div>
            <div className="page-title d-flex justify-content-between align-items-center flex-wrap gap-2">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>Forms</h1></li>
                        <li className="breadcrumb-item active">PDF Forms</li>
                    </ol>
                </nav>
            </div>

            <ConfirmDialog
                isOpen={!!deleting}
                title="Delete form?"
                message={deleting
                    ? `“${deleting.name}” will be deleted${deleting.visas_count ? ` and removed from ${deleting.visas_count} visa${deleting.visas_count === 1 ? '' : 's'}` : ''}. This can't be undone.`
                    : ''}
                confirmText="Delete"
                loadingText="Deleting..."
                isLoading={busyDelete}
                onConfirm={remove}
                onCancel={() => setDeleting(null)}
            />

            <div className="row">
                {showForm && (
                    <div className="col-md-4 mb-4">
                        <div className="card h-auto">
                            <div className="card-header">
                                <h6 className="card-title mb-0">{editing ? 'Edit Form' : 'Upload Form'}</h6>
                            </div>
                            <div className="card-body">
                                <div className="mb-3">
                                    <label className="form-label" htmlFor="pdf-form-name">Form Name <span className="text-danger">*</span></label>
                                    <input
                                        id="pdf-form-name"
                                        type="text"
                                        maxLength={150}
                                        className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                                        placeholder="e.g. Declaration for Birth Registration of Child"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />
                                    {errors.name && <div className="invalid-feedback d-block">{errors.name}</div>}
                                </div>
                                <div className="mb-3">
                                    <label className="form-label" htmlFor="pdf-form-description">Description</label>
                                    <textarea
                                        id="pdf-form-description"
                                        rows={2}
                                        maxLength={1000}
                                        className={`form-control ${errors.description ? 'is-invalid' : ''}`}
                                        placeholder="Optional: when this form is needed"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                    />
                                    {errors.description && <div className="invalid-feedback d-block">{errors.description}</div>}
                                </div>
                                <div className="mb-3">
                                    <label className="form-label" htmlFor="pdf-form-file">
                                        PDF {editing ? <small className="text-muted">(choose only to replace “{editing.file_name}”)</small> : <span className="text-danger">*</span>}
                                    </label>
                                    <input
                                        id="pdf-form-file"
                                        ref={fileRef}
                                        type="file"
                                        accept="application/pdf,.pdf"
                                        className={`form-control ${errors.file ? 'is-invalid' : ''}`}
                                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                                    />
                                    {errors.file && <div className="invalid-feedback d-block">{errors.file}</div>}
                                    <small className="text-muted">PDF, up to 20 MB.</small>
                                </div>
                                <div className="d-flex gap-2">
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={submit}
                                        disabled={processing || !name.trim() || (!editing && !file)}
                                    >
                                        <i className={`fa ${processing ? 'fa-spinner fa-spin' : editing ? 'fa-save' : 'fa-upload'} me-2`}></i>
                                        {processing ? 'Saving...' : editing ? 'Update' : 'Upload'}
                                    </button>
                                    {editing && <button type="button" className="btn btn-outline-secondary" onClick={reset}>Cancel</button>}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className={`${showForm ? 'col-md-8' : 'col-12'} mb-4`}>
                    <div className="card h-auto">
                        <div className="card-body">
                            <div className="mb-3">
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Search by form name, file or visa..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>

                            {shown.length > 0 ? (
                                <div className="table-responsive">
                                    <table className="table table-hover align-middle">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Form</th>
                                                <th>File</th>
                                                <th>Assigned to</th>
                                                <th>Uploaded</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {shown.map((form) => (
                                                <tr key={form.uid} className={editing?.uid === form.uid ? 'table-active' : ''}>
                                                    <td>
                                                        <div className="fw-semibold">{form.name}</div>
                                                        {form.description && <small className="text-muted d-block">{form.description}</small>}
                                                        {form.fields_set === null ? (
                                                            <span className="badge bg-warning text-dark mt-1">Fields not set up</span>
                                                        ) : (
                                                            <span className="badge bg-success mt-1">{form.fields_set} field{form.fields_set === 1 ? '' : 's'} set up</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <i className="fa fa-file-pdf text-danger me-1"></i>
                                                        <span className="small">{form.file_name}</span>
                                                        <small className="text-muted d-block">{sizeLabel(form.file_size)}</small>
                                                    </td>
                                                    <td>
                                                        {form.visas.length === 0 ? (
                                                            <span className="text-muted small">Not assigned</span>
                                                        ) : (
                                                            <div className="d-flex flex-wrap gap-1">
                                                                {form.visas.map((v) => (
                                                                    <a key={v.uid} href={`/admin/visa-services/${v.uid}`} className="badge bg-primary bg-opacity-10 text-primary text-decoration-none">
                                                                        {v.name || 'Visa'}
                                                                    </a>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="small text-nowrap">
                                                        {form.created_at ? new Date(form.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                                                    </td>
                                                    <td>
                                                        <div className="d-flex gap-2">
                                                            <a href={fileUrl(form)} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary" title="View PDF">
                                                                <i className="fa fa-eye"></i>
                                                            </a>
                                                            {can.edit && (
                                                                <a href={`/admin/pdf-forms/${form.uid}/setup`} className="btn btn-sm btn-outline-success" title="Set up fields (what each value becomes for a client)">
                                                                    <i className="fa fa-sliders-h"></i>
                                                                </a>
                                                            )}
                                                            {can.edit && (
                                                                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => startEdit(form)} title="Edit">
                                                                    <i className="fa fa-edit"></i>
                                                                </button>
                                                            )}
                                                            {can.delete && (
                                                                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setDeleting(form)} title="Delete">
                                                                    <i className="fa fa-trash"></i>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="text-center py-5">
                                    <i className="fas fa-file-pdf" style={{ fontSize: '48px', color: '#ccc' }}></i>
                                    <p className="text-muted mt-3 mb-0">{search ? 'No forms match your search' : 'No forms uploaded yet'}</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
