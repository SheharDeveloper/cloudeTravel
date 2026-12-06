import { router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';

export interface VisaPdfForm {
    uid: string;
    name: string;
    description: string | null;
    file_name: string;
    file_size: number | null;
    assigned: boolean;
}

const sizeLabel = (bytes: number | null) =>
    bytes == null ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Visa → Assign Form: tick the uploaded PDF forms this visa uses, then Save. */
export default function VisaFormAssign({ visaUid, initial, canEdit }: { visaUid: string; initial: VisaPdfForm[]; canEdit: boolean }) {
    const [forms, setForms] = useState(initial);
    const [search, setSearch] = useState('');
    const [showMode, setShowMode] = useState<'assigned' | 'all'>(initial.some((f) => f.assigned) ? 'assigned' : 'all');
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const toggle = (uid: string, assigned: boolean) => {
        setForms((prev) => prev.map((f) => (f.uid === uid ? { ...f, assigned } : f)));
        setDirty(true);
    };

    const term = search.trim().toLowerCase();
    const shown = useMemo(
        () => forms
            .filter((f) => showMode === 'all' || f.assigned)
            .filter((f) => !term || f.name.toLowerCase().includes(term) || f.file_name.toLowerCase().includes(term)),
        [forms, showMode, term],
    );
    const assignedCount = forms.filter((f) => f.assigned).length;

    const save = () => {
        setSaving(true);
        router.put(
            `/admin/visa-services/${visaUid}/pdf-forms`,
            { forms: forms.filter((f) => f.assigned).map((f) => f.uid) },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setDirty(false);
                    toast.success('Forms assigned to this visa.');
                },
                onError: (errors) => toast.error(Object.values(errors)[0] || 'Could not save the forms.'),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <div className="card h-auto">
            <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                    <h6 className="card-title mb-1">Assign Form</h6>
                    <small className="text-muted">The PDF forms this visa uses. Upload new ones under <a href="/admin/pdf-forms">Forms</a>.</small>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <small className="text-muted">{assignedCount} assigned</small>
                    {canEdit && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || !dirty}>
                            <i className={`fa ${saving ? 'fa-spinner fa-spin' : 'fa-save'} me-2`}></i>
                            {saving ? 'Saving…' : 'Save'}
                        </button>
                    )}
                </div>
            </div>
            <div className="card-body">
                {forms.length === 0 ? (
                    <div className="text-center py-5">
                        <i className="fas fa-file-pdf" style={{ fontSize: '48px', color: '#ccc' }}></i>
                        <p className="text-muted mt-3 mb-1">No forms uploaded yet.</p>
                        <a href="/admin/pdf-forms" className="btn btn-sm btn-outline-primary"><i className="fa fa-upload me-1"></i>Upload a form</a>
                    </div>
                ) : (
                    <>
                        <div className="row g-2 mb-3 align-items-center">
                            <div className="col-md-auto">
                                <div className="btn-group btn-group-sm" role="group" aria-label="Show">
                                    <button type="button" className={`btn ${showMode === 'assigned' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setShowMode('assigned')}>
                                        <i className="fa fa-check-square me-1"></i>Assigned only
                                    </button>
                                    <button type="button" className={`btn ${showMode === 'all' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setShowMode('all')}>
                                        <i className="fa fa-list me-1"></i>All
                                    </button>
                                </div>
                            </div>
                            <div className="col-md">
                                <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder="Search forms…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>

                        {shown.length === 0 ? (
                            <p className="text-muted mb-0">
                                {showMode === 'assigned' && !term ? 'No forms assigned yet: choose "All" to pick some.' : `Nothing matches “${search}”.`}
                            </p>
                        ) : (
                            <ul className="list-group">
                                {shown.map((form) => (
                                    <li key={form.uid} className="list-group-item d-flex align-items-center gap-3">
                                        <input
                                            type="checkbox"
                                            className="form-check-input mt-0"
                                            checked={form.assigned}
                                            disabled={!canEdit}
                                            onChange={(e) => toggle(form.uid, e.target.checked)}
                                            aria-label={`Assign ${form.name}`}
                                            id={`assign-form-${form.uid}`}
                                        />
                                        <i className="fa fa-file-pdf fa-lg text-danger"></i>
                                        <label htmlFor={`assign-form-${form.uid}`} className="flex-grow-1 mb-0" style={{ cursor: canEdit ? 'pointer' : 'default' }}>
                                            <div className="fw-semibold">{form.name}</div>
                                            <small className="text-muted">
                                                {form.file_name} · {sizeLabel(form.file_size)}
                                                {form.description && <> · {form.description}</>}
                                            </small>
                                        </label>
                                        <a href={`/admin/pdf-forms/${form.uid}/file`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary">
                                            <i className="fa fa-eye me-1"></i>View
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
