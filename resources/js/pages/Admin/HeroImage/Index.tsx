import { useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import toast, { Toaster } from 'react-hot-toast';
import { ProtectedRoute } from '@/lib/ProtectedRoute';
import DeleteConfirmModal from '@/components/DeleteConfirmModal';
import HeroImageForm, { type HeroFormData } from './Form';

interface HeroImage {
    id: number;
    image_url: string;
    title: string | null;
    subtitle: string | null;
    order: number | null;
    status: number;
}

const EMPTY: HeroFormData = { title: '', subtitle: '', order: 1, status: 1 };

/** Hero Images: the home page slider's images (Inertia — saved on /admin/hero-image). */
export default function HeroImageIndex() {
    const { images, offersText, flash, errors } = usePage().props as unknown as {
        images: HeroImage[];
        // null for the superadmin, who has no agency home page
        offersText?: { title: string | null; subtitle: string | null } | null;
        flash?: { success?: string | null };
        errors?: Record<string, string>;
    };
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<HeroImage | null>(null);
    const [formData, setFormData] = useState<HeroFormData>(EMPTY);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState('');
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [offersTitle, setOffersTitle] = useState(offersText?.title ?? '');
    const [offersSubtitle, setOffersSubtitle] = useState(offersText?.subtitle ?? '');
    const [savingText, setSavingText] = useState(false);

    useEffect(() => {
        if (flash?.success) toast.success(flash.success, { id: `${flash.success}-${Date.now()}` });
    }, [flash]);

    // A server error (e.g. the image too large) as a toast too
    useEffect(() => {
        const first = errors && Object.values(errors)[0];
        if (first) toast.error(first);
    }, [errors]);

    const resetForm = () => {
        setFormData(EMPTY);
        setImageFile(null);
        if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
        setImagePreview('');
        setEditing(null);
        setShowForm(false);
        setProgress(null);
    };

    const onFileChange = (file: File | null) => {
        if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
        setImageFile(file);
        setImagePreview(file ? URL.createObjectURL(file) : editing?.image_url ?? '');
    };

    const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const payload: Record<string, string | number | File> = {
            title: formData.title,
            subtitle: formData.subtitle,
            order: formData.order,
            status: formData.status,
        };
        if (imageFile) payload.image_url = imageFile;

        setSaving(true);
        router.post(editing ? `/admin/hero-image/${editing.id}` : '/admin/hero-image', payload, {
            forceFormData: true,
            preserveScroll: true,
            onProgress: (p) => setProgress(p?.percentage ?? null),
            onSuccess: () => resetForm(),
            onFinish: () => {
                setSaving(false);
                setProgress(null);
            },
        });
    };

    const startEdit = (image: HeroImage) => {
        setEditing(image);
        setFormData({
            title: image.title ?? '',
            subtitle: image.subtitle ?? '',
            order: image.order ?? 1,
            status: image.status ?? 1,
        });
        setImageFile(null);
        setImagePreview(image.image_url);
        setShowForm(true);
    };

    const toggleStatus = (image: HeroImage) => {
        router.put(`/admin/hero-image/${image.id}/status`, {}, { preserveScroll: true });
    };

    const saveOffersText = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSavingText(true);
        router.put('/admin/hero-image/offers-text', { offers_title: offersTitle, offers_subtitle: offersSubtitle }, {
            preserveScroll: true,
            onFinish: () => setSavingText(false),
        });
    };

    const confirmDelete = () => {
        if (deleteId === null) return;
        setDeleting(true);
        router.delete(`/admin/hero-image/${deleteId}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteId(null);
            },
        });
    };

    return (
        <ProtectedRoute>
            <div className="page-title">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>Hero Images</h1></li>
                        <li className="breadcrumb-item"><a href="/dashboard">Home</a></li>
                        <li className="breadcrumb-item active" aria-current="page">Hero Images</li>
                    </ol>
                </nav>
            </div>

            <div className="row">
                <div className="col-xl-12">
                    <div className="card" style={{ height: 'auto' }}>
                        <div className="card-header border-0 d-flex align-items-center justify-content-between">
                            <div>
                                <h5 className="card-title mb-0">Hero Images</h5>
                                <small className="text-muted">The home page slider, in order. Only active images are shown.</small>
                            </div>
                            <button
                                onClick={() => (showForm ? resetForm() : setShowForm(true))}
                                className="btn btn-primary btn-sm"
                            >
                                {showForm ? <i className="fa-solid fa-times"></i> : <><i className="fa-solid fa-plus me-1"></i> Add Image</>}
                            </button>
                        </div>

                        {showForm ? (
                            <div className="card-body border-bottom">
                                <HeroImageForm
                                    data={formData}
                                    onChange={(name, value) => setFormData((prev) => ({ ...prev, [name]: value }))}
                                    onFileChange={onFileChange}
                                    onSubmit={onSubmit}
                                    onCancel={resetForm}
                                    isLoading={saving}
                                    progress={progress}
                                    editing={!!editing}
                                    preview={imagePreview}
                                    error={errors?.image_url}
                                />
                            </div>
                        ) : (
                            <div className="card-body p-0">
                                {images.length === 0 ? (
                                    <div className="p-4 text-center text-muted">
                                        <p className="mb-0">No hero images yet. <button onClick={() => setShowForm(true)} className="btn btn-link p-0">Add one</button></p>
                                    </div>
                                ) : (
                                    <div className="table-responsive">
                                        <table className="table table-hover align-middle mb-0">
                                            <thead className="table-light">
                                                <tr>
                                                    <th className="ps-3">#</th>
                                                    <th>Image</th>
                                                    <th>Title</th>
                                                    <th>Subtitle</th>
                                                    <th>Order</th>
                                                    <th>Status</th>
                                                    <th className="text-end pe-3">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {images.map((image, i) => (
                                                    <tr key={image.id}>
                                                        <td className="ps-3">{i + 1}</td>
                                                        <td>
                                                            <a href={image.image_url} target="_blank" rel="noreferrer">
                                                                <img src={image.image_url} alt={image.title ?? ''} style={{ width: 120, height: 50, objectFit: 'cover', borderRadius: 4 }} />
                                                            </a>
                                                        </td>
                                                        <td>{image.title}</td>
                                                        <td>{image.subtitle}</td>
                                                        <td>{image.order}</td>
                                                        <td>
                                                            <div className="form-check form-switch mb-0">
                                                                <input
                                                                    className="form-check-input"
                                                                    type="checkbox"
                                                                    role="switch"
                                                                    checked={image.status === 1}
                                                                    onChange={() => toggleStatus(image)}
                                                                    style={{ cursor: 'pointer', width: '2.6em', height: '1.4em' }}
                                                                />
                                                            </div>
                                                        </td>
                                                        <td className="text-end pe-3">
                                                            <div className="d-flex gap-2 justify-content-end">
                                                                <button onClick={() => startEdit(image)} className="btn btn-warning btn-xs light" title="Edit">
                                                                    <i className="fa-solid fa-pen"></i>
                                                                </button>
                                                                <button onClick={() => setDeleteId(image.id)} disabled={deleting} className="btn btn-danger btn-xs light" title="Delete">
                                                                    <i className="fa-solid fa-trash"></i>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {offersText && (
                <div className="card" style={{ height: 'auto' }}>
                    <div className="card-header border-0">
                        <div>
                            <h5 className="card-title mb-0">Offers Section Text</h5>
                            <small className="text-muted">The heading above the offers on the home page. Leave a box empty to show the standard text.</small>
                        </div>
                    </div>
                    <div className="card-body">
                        <form onSubmit={saveOffersText}>
                            <div className="mb-3">
                                <label className="form-label" htmlFor="offers-title">Heading</label>
                                <input
                                    id="offers-title"
                                    type="text"
                                    className={`form-control ${errors?.offers_title ? 'is-invalid' : ''}`}
                                    value={offersTitle}
                                    onChange={(e) => setOffersTitle(e.target.value)}
                                    maxLength={255}
                                    placeholder="Prices are down, summer is on"
                                />
                            </div>
                            <div className="mb-3">
                                <label className="form-label" htmlFor="offers-subtitle">Small text</label>
                                <input
                                    id="offers-subtitle"
                                    type="text"
                                    className={`form-control ${errors?.offers_subtitle ? 'is-invalid' : ''}`}
                                    value={offersSubtitle}
                                    onChange={(e) => setOffersSubtitle(e.target.value)}
                                    maxLength={500}
                                    placeholder="Discover our exclusive featured packages for unforgettable getaways"
                                />
                            </div>
                            <button type="submit" className="btn btn-primary" disabled={savingText}>
                                {savingText ? 'Saving…' : 'Save Text'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <DeleteConfirmModal
                show={deleteId !== null}
                title="Delete Hero Image"
                message="Are you sure you want to delete this hero image? This action cannot be undone."
                isDeleting={deleting}
                onConfirm={confirmDelete}
                onCancel={() => setDeleteId(null)}
            />
            <Toaster position="top-right" />
        </ProtectedRoute>
    );
}
