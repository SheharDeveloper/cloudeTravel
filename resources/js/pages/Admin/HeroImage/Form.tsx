import { useState } from 'react';

export interface HeroFormData {
    title: string;
    subtitle: string;
    order: number;
    status: number;
}

interface HeroImageFormProps {
    data: HeroFormData;
    onChange: (name: keyof HeroFormData, value: string | number) => void;
    onFileChange: (file: File | null) => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onCancel: () => void;
    isLoading: boolean;
    // Upload progress (%), while a large image is sent
    progress?: number | null;
    editing: boolean;
    preview?: string;
    error?: string;
}

const MAX_MB = 20;

/** Add / edit a hero image: a high-resolution image (up to 20 MB), title, subtitle, order and status. */
export default function HeroImageForm({ data, onChange, onFileChange, onSubmit, onCancel, isLoading, progress, editing, preview, error }: HeroImageFormProps) {
    const [info, setInfo] = useState<string>('');
    const [localError, setLocalError] = useState<string>('');

    const pick = (file: File | null) => {
        setLocalError('');
        setInfo('');
        if (file && file.size > MAX_MB * 1024 * 1024) {
            setLocalError(`The image is ${(file.size / 1048576).toFixed(1)} MB — it may be up to ${MAX_MB} MB.`);
            onFileChange(null);
            return;
        }
        onFileChange(file);
        if (file) {
            // Show the picked image's size and resolution
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                const low = img.naturalWidth < 1600;
                setInfo(`${img.naturalWidth} × ${img.naturalHeight}px · ${(file.size / 1048576).toFixed(1)} MB${low ? ' — tip: 1920px wide or more looks sharper' : ''}`);
                URL.revokeObjectURL(url);
            };
            img.src = url;
        }
    };

    return (
        <form onSubmit={onSubmit}>
            <div className="mb-3">
                <label className="form-label">Image {editing && <small className="text-muted">(leave empty to keep the current one)</small>}</label>
                <input
                    type="file"
                    className={`form-control ${localError || error ? 'is-invalid' : ''}`}
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => pick(e.target.files?.[0] || null)}
                    required={!editing}
                />
                <small className="text-muted d-block mt-1">
                    High-resolution images are kept at full quality: JPG, PNG, WEBP or GIF, up to {MAX_MB} MB. Best: 1920 × 700px or larger (wide).
                </small>
                {info && <small className="text-success d-block"><i className="fa fa-image me-1"></i>{info}</small>}
                {(localError || error) && <div className="invalid-feedback d-block">{localError || error}</div>}
            </div>
            <div className="row">
                <div className="col-md-6 mb-3">
                    <label className="form-label">Title</label>
                    <input type="text" className="form-control" value={data.title} onChange={(e) => onChange('title', e.target.value)} placeholder="Enter hero title" />
                </div>
                <div className="col-md-6 mb-3">
                    <label className="form-label">Subtitle</label>
                    <input type="text" className="form-control" value={data.subtitle} onChange={(e) => onChange('subtitle', e.target.value)} placeholder="Enter hero subtitle" />
                </div>
                <div className="col-md-3 mb-3">
                    <label className="form-label">Order</label>
                    <input type="number" min={0} className="form-control" value={data.order} onChange={(e) => onChange('order', parseInt(e.target.value || '0', 10))} />
                </div>
                <div className="col-md-3 mb-3">
                    <label className="form-label">Status</label>
                    <select className="form-select" value={data.status} onChange={(e) => onChange('status', parseInt(e.target.value, 10))}>
                        <option value={1}>Active</option>
                        <option value={0}>Inactive</option>
                    </select>
                </div>
            </div>
            {preview && (
                <div className="mb-3">
                    <label className="form-label d-block">Preview</label>
                    <img src={preview} alt="Preview" style={{ width: '100%', maxWidth: 640, aspectRatio: '1920 / 700', objectFit: 'cover', borderRadius: 6 }} />
                </div>
            )}
            {progress != null && (
                <div className="progress mb-3" style={{ height: 6 }}>
                    <div className="progress-bar" style={{ width: `${progress}%` }}></div>
                </div>
            )}
            <div className="d-flex gap-2">
                <button type="submit" className="btn btn-primary" disabled={isLoading || !!localError}>
                    {isLoading ? <><span className="spinner-border spinner-border-sm me-2"></span>{progress != null ? `Uploading ${progress}%` : 'Saving…'}</> : editing ? 'Update Image' : 'Add Image'}
                </button>
                <button type="button" className="btn btn-light" onClick={onCancel} disabled={isLoading}>Cancel</button>
            </div>
        </form>
    );
}
