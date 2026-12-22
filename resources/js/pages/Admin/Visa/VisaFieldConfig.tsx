import { useMemo, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import ConfirmDialog from '@/components/ConfirmDialog';
import toast from 'react-hot-toast';

export interface ConfigField {
    id: number;
    field_name: string;
    field_type: string;
    options: string[];
    // Yes / No: the follow-up section the chosen answer opens (e.g. "Reason")
    follow_up?: FollowUp | null;
    // Declaration: the text the applicant accepts with a tick
    declaration?: string | null;
    // The field's own section; it's "moved" for this visa when listed elsewhere
    home_section_id: number;
    // Created by hand (Add Field): can be deleted. used_by = visas that have it on
    is_custom?: boolean;
    used_by?: number;
    enabled: boolean;
    required: boolean;
}

// Types whose answers come from a list of options
const CHOICE_TYPES = ['select', 'radio', 'checkbox'];

export interface FollowUpField {
    name: string;
    type: string;
    required: boolean;
    // Dropdown / radio / checkboxes: the choices; declaration: the text accepted
    options?: string[];
    text?: string;
    // A Yes / No here can open its own follow-up section
    follow_up?: FollowUp | null;
}

const DEFAULT_DECLARATION = 'I confirm that the information given is true and correct.';
const fieldTypeHint = (type: string) => ({ select: 'Dropdown', radio: 'Radio button', checkbox: 'Checkbox' } as Record<string, string>)[type] ?? '';

// How deep follow-ups go (matches VisaField::FOLLOW_UP_DEPTH)
const FOLLOW_UP_DEPTH = 3;

const newFollowUp = (): FollowUp => ({ show_when: 'Yes', fields: [{ name: 'Reason', type: 'textarea', required: true }] });

/** Trimmed names; a follow-up kept only on a Yes / No */
const cleanFollowUp = (followUp: FollowUp, level = 1): FollowUp => ({
    show_when: followUp.show_when,
    fields: followUp.fields.map((f) => {
        // No Yes / No on the last level
        const type = f.type === 'yesno' && level >= FOLLOW_UP_DEPTH ? 'text' : f.type;
        return {
            name: f.name.trim(),
            type,
            required: f.required,
            ...(CHOICE_TYPES.includes(type) ? { options: [...new Set((f.options ?? []).map((o) => o.trim()).filter(Boolean))] } : {}),
            ...(type === 'declaration' ? { text: (f.text ?? '').trim() || DEFAULT_DECLARATION } : {}),
            ...(type === 'yesno' && f.follow_up ? { follow_up: cleanFollowUp(f.follow_up, level + 1) } : {}),
        };
    }),
});

/** Every follow-up field, at every level, has a name */
const followUpNamed = (followUp: FollowUp): boolean =>
    followUp.fields.every((f) => f.name.trim() !== '' && (f.type !== 'yesno' || !f.follow_up || followUpNamed(f.follow_up)));

/** Every follow-up dropdown / radio / checkboxes, at every level, has at least one option */
const followUpHasOptions = (followUp: FollowUp): boolean =>
    followUp.fields.every((f) =>
        (!CHOICE_TYPES.includes(f.type) || (f.options ?? []).some((o) => o.trim() !== ''))
        && (f.type !== 'yesno' || !f.follow_up || followUpHasOptions(f.follow_up)));

export interface FollowUp {
    show_when: 'Yes' | 'No';
    fields: FollowUpField[];
}

/** The Add / Edit field popup: name, type and (for choice types) options. */
type FieldDraft = { mode: 'add'; sectionId: number } | { mode: 'edit'; field: ConfigField };

export interface ConfigSection {
    id: number;
    section_name: string;
    // Added by hand (Add Section): can be renamed / deleted
    is_custom?: boolean;
    // The application form step: 1 Personal Info, 2 Travel Details (null = worked out from the name)
    step?: number | null;
    enabled: boolean;
    fields: ConfigField[];
}

/** The Add / Edit section popup. */
type SectionDraft = { id: number | null; name: string; step: '' | '1' | '2' };
const STEP_LABELS: Record<string, string> = { '1': 'Personal Info', '2': 'Travel Details' };

interface Props {
    visaUid: string;
    visaName: string;
    countryLabel: string;
    initial: ConfigSection[];
    fieldTypes: Record<string, string>;
    followUpTypes: Record<string, string>;
}

type DragItem = { kind: 'section'; id: number } | { kind: 'field'; sectionId: number; id: number };

const moveBefore = <T extends { id: number }>(list: T[], dragId: number, targetId: number): T[] => {
    if (dragId === targetId) return list;
    const dragged = list.find((item) => item.id === dragId);
    if (!dragged) return list;
    const rest = list.filter((item) => item.id !== dragId);
    const at = rest.findIndex((item) => item.id === targetId);
    if (at < 0) return list;
    rest.splice(at, 0, dragged);
    return rest;
};

export default function VisaFieldConfig({ visaUid, visaName, countryLabel, initial, fieldTypes, followUpTypes }: Props) {
    const [sections, setSections] = useState<ConfigSection[]>(initial);
    // The assigned sections start open, so their fields show straight away
    const [expanded, setExpanded] = useState<Set<number>>(
        () => new Set(initial.filter((s) => s.enabled && s.fields.some((f) => f.enabled)).map((s) => s.id)),
    );
    const [search, setSearch] = useState('');
    // View: only what's assigned to this visa (default, when something is), or everything to choose from
    const [showMode, setShowMode] = useState<'assigned' | 'all'>(
        initial.some((s) => s.enabled && s.fields.some((f) => f.enabled)) ? 'assigned' : 'all',
    );
    // One section, or all
    const [sectionFilter, setSectionFilter] = useState<number | 'all'>('all');
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    // Messages show as toasts (top right)
    const setMessage = (m: { type: 'success' | 'danger'; text: string } | null) => {
        if (m) (m.type === 'success' ? toast.success : toast.error)(m.text);
    };
    const dragging = useRef<DragItem | null>(null);
    const [overKey, setOverKey] = useState<string | null>(null);

    const term = search.trim().toLowerCase();
    const searching = term !== '';

    const update = (next: ConfigSection[]) => {
        setSections(next);
        setDirty(true);
        setMessage(null);
    };

    const patchSection = (sectionId: number, patch: (section: ConfigSection) => ConfigSection) =>
        update(sections.map((section) => (section.id === sectionId ? patch(section) : section)));

    const toggleExpanded = (sectionId: number) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(sectionId)) next.delete(sectionId);
            else next.add(sectionId);
            return next;
        });

    const setAll = (enabled: boolean) =>
        update(
            sections.map((section) => ({
                ...section,
                enabled,
                fields: section.fields.map((field) => ({ ...field, enabled, required: enabled ? field.required : false })),
            })),
        );

    const toggleField = (sectionId: number, fieldId: number, enabled: boolean) =>
        patchSection(sectionId, (section) => ({
            ...section,
            // Choosing a field switches its section on; otherwise it would never be saved.
            enabled: enabled ? true : section.enabled,
            fields: section.fields.map((field) =>
                field.id === fieldId ? { ...field, enabled, required: enabled ? field.required : false } : field,
            ),
        }));

    const setSectionFields = (sectionId: number, enabled: boolean) =>
        patchSection(sectionId, (section) => ({
            ...section,
            enabled: enabled ? true : section.enabled,
            fields: section.fields.map((field) => ({ ...field, enabled, required: enabled ? field.required : false })),
        }));

    // ---- move a field to another section (for this visa only) ----
    const moveField = (fromId: number, fieldId: number, toId: number) => {
        if (fromId === toId) return;
        const field = sections.find((s) => s.id === fromId)?.fields.find((f) => f.id === fieldId);
        if (!field) return;
        update(
            sections.map((section) => {
                if (section.id === fromId) return { ...section, fields: section.fields.filter((f) => f.id !== fieldId) };
                if (section.id === toId) {
                    // An enabled field switches its new section on, so it's saved there
                    return { ...section, enabled: field.enabled ? true : section.enabled, fields: [...section.fields, field] };
                }
                return section;
            }),
        );
        setExpanded((prev) => new Set(prev).add(toId));
    };

    // ---- add / edit a field (saved straight away; Save keeps it on this visa) ----
    const [draft, setDraft] = useState<FieldDraft | null>(null);

    const onFieldSaved = (saved: ConfigField) => {
        if (draft?.mode === 'add') {
            // New: switched on at the end of its section (Save keeps it on)
            update(sections.map((section) =>
                section.id === draft.sectionId
                    ? { ...section, enabled: true, fields: [...section.fields, saved] }
                    : section,
            ));
            setExpanded((prev) => new Set(prev).add(draft.sectionId));
            setMessage({ type: 'success', text: `“${saved.field_name}” added. Click Save to keep it on this visa.` });
        } else {
            // Edited: same field, wherever it is listed; keep this visa's choices
            setSections((prev) => prev.map((section) => ({
                ...section,
                fields: section.fields.map((f) =>
                    f.id === saved.id ? { ...f, field_name: saved.field_name, field_type: saved.field_type, options: saved.options, follow_up: saved.follow_up, declaration: saved.declaration } : f,
                ),
            })));
            setMessage({ type: 'success', text: `“${saved.field_name}” updated.` });
        }
        setDraft(null);
    };

    // ---- delete a field created by hand (from every visa; saved straight away) ----
    const [deleting, setDeleting] = useState<ConfigField | null>(null);
    const [busyDelete, setBusyDelete] = useState(false);

    const deleteField = async () => {
        if (!deleting) return;
        setBusyDelete(true);
        try {
            const { data } = await axios.delete(`/admin/visa-services/${visaUid}/fields/${deleting.id}`);
            // Gone from the list, wherever it is (it doesn't change this visa's other unsaved choices)
            setSections((prev) => prev.map((s) => ({ ...s, fields: s.fields.filter((f) => f.id !== deleting.id) })));
            setMessage({
                type: 'success',
                text: data.removed_completely
                    ? `“${deleting.field_name}” deleted.`
                    : `“${deleting.field_name}” removed from every visa. Applications that already answered it keep their answers.`,
            });
        } catch (e) {
            const msg = axios.isAxiosError(e) ? (e.response?.data?.message as string | undefined) : undefined;
            setMessage({ type: 'danger', text: msg || 'Could not delete the field.' });
        } finally {
            setBusyDelete(false);
            setDeleting(null);
        }
    };

    const sectionName = (id: number) => sections.find((s) => s.id === id)?.section_name ?? '';

    // ---- add / rename / delete a section (saved straight away) ----
    const [sectionDraft, setSectionDraft] = useState<SectionDraft | null>(null);
    const [sectionError, setSectionError] = useState<string | null>(null);
    const [savingSection, setSavingSection] = useState(false);

    const openSection = (section?: ConfigSection) => {
        setSectionError(null);
        setSectionDraft(section
            ? { id: section.id, name: section.section_name, step: section.step ? (String(section.step) as '1' | '2') : '' }
            : { id: null, name: '', step: '' });
    };

    const saveSection = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!sectionDraft) return;
        if (!sectionDraft.name.trim()) {
            setSectionError('Enter the section name.');
            return;
        }
        setSavingSection(true);
        setSectionError(null);
        const body = { section_name: sectionDraft.name.trim(), step: sectionDraft.step || null };
        try {
            if (sectionDraft.id === null) {
                const { data } = await axios.post(`/admin/visa-services/${visaUid}/sections`, body);
                const created = data.section as ConfigSection;
                // Switched on for this visa (already saved), at the end; open so a field can be added
                setSections((prev) => [...prev.filter((s) => s.enabled), created, ...prev.filter((s) => !s.enabled)]);
                setExpanded((prev) => new Set(prev).add(created.id));
                setMessage({ type: 'success', text: `Section “${created.section_name}” added to this visa. Now add its fields.` });
                setDraft({ mode: 'add', sectionId: created.id });
            } else {
                const { data } = await axios.put(`/admin/visa-services/${visaUid}/sections/${sectionDraft.id}`, body);
                const saved = data.section as ConfigSection;
                setSections((prev) => prev.map((s) => (s.id === saved.id ? { ...s, section_name: saved.section_name, step: saved.step } : s)));
                setMessage({ type: 'success', text: `Section “${saved.section_name}” updated.` });
            }
            setSectionDraft(null);
        } catch (err) {
            const res = axios.isAxiosError(err) ? err.response?.data : undefined;
            setSectionError((res?.errors && (Object.values(res.errors)[0] as string[])[0]) || res?.message || 'Could not save the section.');
        } finally {
            setSavingSection(false);
        }
    };

    // Delete asks first in the app's own confirm popup (ConfirmDialog), like deleting a field
    const [deletingSection, setDeletingSection] = useState<ConfigSection | null>(null);
    const [busySectionDelete, setBusySectionDelete] = useState(false);

    const askDeleteSection = (section: ConfigSection) => {
        if (section.fields.length > 0) {
            setMessage({ type: 'danger', text: `Delete or move the fields in “${section.section_name}” first.` });
            return;
        }
        setDeletingSection(section);
    };

    const deleteSection = async () => {
        const section = deletingSection;
        if (!section) return;
        setBusySectionDelete(true);
        try {
            await axios.delete(`/admin/visa-services/${visaUid}/sections/${section.id}`);
            setSections((prev) => prev.filter((s) => s.id !== section.id));
            setMessage({ type: 'success', text: `Section “${section.section_name}” deleted.` });
        } catch (err) {
            const res = axios.isAxiosError(err) ? err.response?.data : undefined;
            setMessage({ type: 'danger', text: (res?.errors && (Object.values(res.errors)[0] as string[])[0]) || res?.message || 'Could not delete the section.' });
        } finally {
            setBusySectionDelete(false);
            setDeletingSection(null);
        }
    };

    // ---- drag and drop (handle-initiated, native HTML5) ----
    const startDrag = (item: DragItem) => (e: React.DragEvent) => {
        dragging.current = item;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(item.id));
        // Show the whole row (the handle's parent) as the drag image.
        const row = (e.currentTarget as HTMLElement).parentElement;
        if (row) e.dataTransfer.setDragImage(row, 16, 16);
    };

    const endDrag = () => {
        dragging.current = null;
        setOverKey(null);
    };

    const dragOverSection = (sectionId: number) => (e: React.DragEvent) => {
        if (dragging.current?.kind !== 'section') return;
        e.preventDefault();
        setOverKey(`s${sectionId}`);
    };

    const dropOnSection = (sectionId: number) => (e: React.DragEvent) => {
        const item = dragging.current;
        if (item?.kind !== 'section') return;
        e.preventDefault();
        update(moveBefore(sections, item.id, sectionId));
        endDrag();
    };

    const dragOverField = (sectionId: number, fieldId: number) => (e: React.DragEvent) => {
        const item = dragging.current;
        if (item?.kind !== 'field' || item.sectionId !== sectionId) return;
        e.preventDefault();
        setOverKey(`f${fieldId}`);
    };

    const dropOnField = (sectionId: number, fieldId: number) => (e: React.DragEvent) => {
        const item = dragging.current;
        if (item?.kind !== 'field' || item.sectionId !== sectionId) return;
        e.preventDefault();
        patchSection(sectionId, (section) => ({ ...section, fields: moveBefore(section.fields, item.id, fieldId) }));
        endDrag();
    };

    // ---- search ----
    const visibleSections = useMemo(() => {
        const assignedOnly = showMode === 'assigned';
        return sections
            .filter((section) => sectionFilter === 'all' || section.id === sectionFilter)
            // "Assigned only": sections switched on for this visa, with their chosen fields
            .filter((section) => !assignedOnly || section.enabled)
            .map((section) => {
                let fields = assignedOnly ? section.fields.filter((field) => field.enabled) : section.fields;
                if (searching && !section.section_name.toLowerCase().includes(term)) {
                    fields = fields.filter((field) => field.field_name.toLowerCase().includes(term));
                }
                return { section, fields };
            })
            // Hide sections with nothing to show, except a chosen section or a new empty one (so its "Add Field" stays reachable)
            .filter(({ section, fields }) => fields.length > 0 || (!searching && (sectionFilter !== 'all' || !assignedOnly || section.fields.length === 0 || !!section.is_custom)));
    }, [sections, term, searching, showMode, sectionFilter]);

    const enabledSections = sections.filter((section) => section.enabled).length;
    const enabledFields = sections.reduce(
        (sum, section) => sum + (section.enabled ? section.fields.filter((field) => field.enabled).length : 0),
        0,
    );

    const save = () => {
        const payload = sections
            .filter((section) => section.enabled)
            .map((section) => ({
                visa_section_id: section.id,
                fields: section.fields
                    .filter((field) => field.enabled)
                    .map((field) => ({ visa_field_id: field.id, is_required: field.required })),
            }));

        setSaving(true);
        router.put(
            `/admin/visa-services/${visaUid}/fields`,
            { sections: payload },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setDirty(false);
                    setMessage({ type: 'success', text: 'Field configuration saved.' });
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    setMessage({ type: 'danger', text: first || 'Could not save the field configuration.' });
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    const dropTarget = (key: string) => (overKey === key ? { outline: '2px dashed #0d6efd', outlineOffset: -2 } : undefined);

    return (
        <div className="card h-auto">
            <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                    <h6 className="card-title mb-1">Section Configuration</h6>
                    <div className="small text-muted">
                        <span className="me-3">Visa Name: <strong className="text-body">{visaName}</strong></span>
                        <span>Country: <strong className="text-body">{countryLabel}</strong></span>
                    </div>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <small className="text-muted">{enabledSections} sections · {enabledFields} fields</small>
                    <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => openSection()}>
                        <i className="fa fa-plus me-1"></i>Add Section
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || !dirty}>
                        <i className={`fa ${saving ? 'fa-spinner fa-spin' : 'fa-save'} me-2`}></i>
                        {saving ? 'Saving…' : 'Save'}
                    </button>
                </div>
            </div>

            <div className="card-body">
                <div className="row g-2 mb-3 align-items-center">
                    <div className="col-md-auto">
                        {/* Assigned only / All */}
                        <div className="btn-group btn-group-sm" role="group" aria-label="Show">
                            <button
                                type="button"
                                className={`btn ${showMode === 'assigned' ? 'btn-primary' : 'btn-outline-primary'}`}
                                onClick={() => setShowMode('assigned')}
                            >
                                <i className="fa fa-check-square me-1"></i>Assigned only
                            </button>
                            <button
                                type="button"
                                className={`btn ${showMode === 'all' ? 'btn-primary' : 'btn-outline-primary'}`}
                                onClick={() => setShowMode('all')}
                            >
                                <i className="fa fa-list me-1"></i>All
                            </button>
                        </div>
                    </div>
                    <div className="col-md-3">
                        <select
                            className="form-select form-select-sm"
                            value={sectionFilter}
                            onChange={(e) => {
                                const v = e.target.value === 'all' ? 'all' : Number(e.target.value);
                                setSectionFilter(v);
                                // Open the chosen section straight away
                                if (v !== 'all') setExpanded((prev) => new Set(prev).add(v));
                            }}
                            aria-label="Section"
                        >
                            <option value="all">All sections</option>
                            {sections
                                .filter((s) => showMode === 'all' || s.enabled)
                                .map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.section_name} ({s.fields.filter((f) => f.enabled).length}/{s.fields.length})
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="col-md">
                        <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Search sections or fields…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <div className="col-md-auto d-flex flex-wrap justify-content-md-end gap-2">
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAll(true)}>
                            Select All
                        </button>
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAll(false)}>
                            Clear All
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            onClick={() => setExpanded(expanded.size > 0 ? new Set() : new Set(sections.map((s) => s.id)))}
                        >
                            {expanded.size > 0 ? 'Collapse All' : 'Expand All'}
                        </button>
                    </div>
                </div>

                {visibleSections.length === 0 && <p className="text-muted mb-0">Nothing matches “{search}”.</p>}

                <div className="d-flex flex-column gap-2">
                    {visibleSections.map(({ section, fields }) => {
                        const isOpen = searching || expanded.has(section.id);
                        const selected = section.fields.filter((field) => field.enabled).length;
                
                        return (
                            <div
                                key={section.id}
                                className="border rounded"
                                style={dropTarget(`s${section.id}`)}
                                onDragOver={dragOverSection(section.id)}
                                onDrop={dropOnSection(section.id)}
                            >
                                <div className="d-flex align-items-center gap-2 px-3 py-2 bg-light rounded-top">
                                    <span
                                        draggable={!searching}
                                        onDragStart={startDrag({ kind: 'section', id: section.id })}
                                        onDragEnd={endDrag}
                                        title={searching ? 'Clear the search to reorder' : 'Drag to reorder'}
                                        style={{ cursor: searching ? 'not-allowed' : 'grab', opacity: searching ? 0.4 : 1 }}
                                    >
                                        <i className="fa fa-grip-vertical text-muted"></i>
                                    </span>
                                    <input
                                        type="checkbox"
                                        className="form-check-input mt-0"
                                        checked={section.enabled}
                                        onChange={(e) => patchSection(section.id, (s) => ({ ...s, enabled: e.target.checked }))}
                                        aria-label={`Enable ${section.section_name}`}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-link text-start text-decoration-none p-0 flex-grow-1 fw-semibold text-body"
                                        onClick={() => toggleExpanded(section.id)}
                                    >
                                        {section.section_name}
                                        <small className="text-muted fw-normal ms-2">
                                            {selected}/{section.fields.length} fields
                                        </small>
                                        {section.step && (
                                            <span className="badge bg-light text-dark border fw-normal ms-2">Step {section.step}: {STEP_LABELS[String(section.step)]}</span>
                                        )}
                                        {section.is_custom && <span className="badge bg-info-subtle text-info-emphasis fw-normal ms-2">Custom</span>}
                                    </button>
                                    {section.is_custom && (
                                        <>
                                            <button type="button" className="btn btn-link btn-sm p-0 text-secondary" title="Rename section" onClick={() => openSection(section)}>
                                                <i className="fa fa-pen"></i>
                                            </button>
                                            <button type="button" className="btn btn-link btn-sm p-0 text-danger" title="Delete section" onClick={() => askDeleteSection(section)}>
                                                <i className="fa fa-trash"></i>
                                            </button>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        className="btn btn-link btn-sm p-0"
                                        onClick={() => toggleExpanded(section.id)}
                                        aria-label={isOpen ? 'Collapse' : 'Expand'}
                                    >
                                        <i className={`fa fa-chevron-${isOpen ? 'up' : 'down'}`}></i>
                                    </button>
                                </div>

                                {isOpen && (
                                    <div className="p-3 border-top">
                                        <div className="d-flex gap-2 mb-2">
                                            <button type="button" className="btn btn-outline-secondary btn-sm py-0" onClick={() => setSectionFields(section.id, true)}>
                                                Select all fields
                                            </button>
                                            <button type="button" className="btn btn-outline-secondary btn-sm py-0" onClick={() => setSectionFields(section.id, false)}>
                                                Clear
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-primary btn-sm py-0 ms-auto"
                                                onClick={() => setDraft({ mode: 'add', sectionId: section.id })}
                                            >
                                                <i className="fa fa-plus me-1"></i>Add Field
                                            </button>
                                        </div>

                                        <ul className="list-unstyled mb-0">
                                            {fields.map((field) => {
                                                return (
                                                    <li
                                                        key={field.id}
                                                        className="d-flex align-items-center gap-2 py-1 px-2 rounded"
                                                        style={dropTarget(`f${field.id}`)}
                                                        onDragOver={dragOverField(section.id, field.id)}
                                                        onDrop={dropOnField(section.id, field.id)}
                                                    >
                                                        <span
                                                            draggable={!searching}
                                                            onDragStart={startDrag({ kind: 'field', sectionId: section.id, id: field.id })}
                                                            onDragEnd={endDrag}
                                                            title={searching ? 'Clear the search to reorder' : 'Drag to reorder'}
                                                            style={{ cursor: searching ? 'not-allowed' : 'grab', opacity: searching ? 0.4 : 1 }}
                                                        >
                                                            <i className="fa fa-grip-vertical text-muted"></i>
                                                        </span>
                                                        <label className="d-flex align-items-center gap-2 flex-grow-1 mb-0" style={{ cursor: 'pointer' }}>
                                                            <input
                                                                type="checkbox"
                                                                className="form-check-input mt-0"
                                                                checked={field.enabled}
                                                                onChange={(e) => toggleField(section.id, field.id, e.target.checked)}
                                                            />
                                                            {field.field_name}
                                                            <span className="badge bg-light text-muted border fw-normal">
                                                                {fieldTypes[field.field_type] ?? field.field_type}
                                                                {CHOICE_TYPES.includes(field.field_type) && field.options.length > 0 && ` · ${field.options.length}`}
                                                            </span>
                                                            {field.follow_up && (
                                                                <span className="badge bg-warning bg-opacity-10 text-warning-emphasis border fw-normal" title={`On "${field.follow_up.show_when}": ${field.follow_up.fields.map((f) => f.name).join(', ')}`}>
                                                                    {field.follow_up.show_when} → {field.follow_up.fields.length} more field{field.follow_up.fields.length === 1 ? '' : 's'}
                                                                </span>
                                                            )}
                                                            {field.home_section_id !== section.id && (
                                                                <span className="badge bg-info bg-opacity-10 text-info fw-normal" title="Moved for this visa only">
                                                                    from {sectionName(field.home_section_id)}
                                                                </span>
                                                            )}
                                                        </label>
                                                        <select
                                                            className="form-select form-select-sm"
                                                            style={{ width: 230 }}
                                                            value={section.id}
                                                            onChange={(e) => moveField(section.id, field.id, Number(e.target.value))}
                                                            title="Move to another section (this visa only)"
                                                            aria-label={`Move ${field.field_name} to section`}
                                                        >
                                                            {sections.map((s) => (
                                                                <option key={s.id} value={s.id}>
                                                                    {s.id === section.id ? `✓ ${s.section_name}` : `→ ${s.section_name}`}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <button
                                                            type="button"
                                                            className="btn btn-link btn-sm p-0 text-muted"
                                                            onClick={() => setDraft({ mode: 'edit', field })}
                                                            title="Edit name, type and options"
                                                            aria-label={`Edit ${field.field_name}`}
                                                        >
                                                            <i className="fa fa-pen"></i>
                                                        </button>
                                                        {/* Only fields created by hand can be deleted */}
                                                        {field.is_custom && (
                                                            <button
                                                                type="button"
                                                                className="btn btn-link btn-sm p-0 text-danger"
                                                                onClick={() => setDeleting(field)}
                                                                title="Delete this field"
                                                                aria-label={`Delete ${field.field_name}`}
                                                            >
                                                                <i className="fa fa-trash"></i>
                                                            </button>
                                                        )}
                                                        <label
                                                            className="d-flex align-items-center gap-1 mb-0 small text-muted"
                                                            style={{ cursor: field.enabled ? 'pointer' : 'not-allowed' }}
                                                        >
                                                            Required
                                                            <input
                                                                type="checkbox"
                                                                className="form-check-input mt-0"
                                                                checked={field.required}
                                                                disabled={!field.enabled}
                                                                onChange={(e) =>
                                                                    patchSection(section.id, (s) => ({
                                                                        ...s,
                                                                        fields: s.fields.map((f) => (f.id === field.id ? { ...f, required: e.target.checked } : f)),
                                                                    }))
                                                                }
                                                            />
                                                        </label>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <ConfirmDialog
                isOpen={!!deleting}
                title="Delete field?"
                message={deleting
                    ? `“${deleting.field_name}” will be removed from ${(deleting.used_by ?? 0) > 1 ? `all ${deleting.used_by} visas that use it` : 'every visa'}. This can't be undone.`
                    : ''}
                confirmText="Delete"
                loadingText="Deleting..."
                isLoading={busyDelete}
                onConfirm={deleteField}
                onCancel={() => setDeleting(null)}
            />

            <ConfirmDialog
                isOpen={!!deletingSection}
                title="Delete section?"
                message={deletingSection
                    ? `The section “${deletingSection.section_name}” will be removed from every visa. This can't be undone.`
                    : ''}
                confirmText="Delete"
                loadingText="Deleting..."
                isLoading={busySectionDelete}
                onConfirm={deleteSection}
                onCancel={() => setDeletingSection(null)}
            />

            {draft && (
                <FieldEditor
                    visaUid={visaUid}
                    draft={draft}
                    sectionName={draft.mode === 'add' ? sectionName(draft.sectionId) : sectionName(draft.field.home_section_id)}
                    fieldTypes={fieldTypes}
                    followUpTypes={followUpTypes}
                    onClose={() => setDraft(null)}
                    onSaved={onFieldSaved}
                />
            )}

            {sectionDraft && (
                <>
                    <div className="modal fade show d-block" tabIndex={-1} role="dialog" onClick={() => !savingSection && setSectionDraft(null)}>
                        <div className="modal-dialog modal-dialog-centered" role="document" onClick={(e) => e.stopPropagation()}>
                            <form className="modal-content" onSubmit={saveSection}>
                                <div className="modal-header">
                                    <h5 className="modal-title">{sectionDraft.id === null ? `Add Section to ${visaName}` : 'Edit Section'}</h5>
                                    <button type="button" className="btn-close" aria-label="Close" onClick={() => setSectionDraft(null)}></button>
                                </div>
                                <div className="modal-body">
                                    <div className="mb-3">
                                        <label className="form-label">Section name <span className="text-danger">*</span></label>
                                        <input
                                            className={`form-control ${sectionError ? 'is-invalid' : ''}`}
                                            maxLength={120}
                                            autoFocus
                                            placeholder="e.g. Previous Visits, Employer Details"
                                            value={sectionDraft.name}
                                            onChange={(e) => setSectionDraft({ ...sectionDraft, name: e.target.value })}
                                        />
                                        {sectionError && <div className="invalid-feedback">{sectionError}</div>}
                                    </div>
                                    <div>
                                        <label className="form-label">Show in the application form on</label>
                                        <select className="form-select" value={sectionDraft.step} onChange={(e) => setSectionDraft({ ...sectionDraft, step: e.target.value as SectionDraft['step'] })}>
                                            <option value="">Automatic (from the section name)</option>
                                            <option value="1">Step 1: Personal Info</option>
                                            <option value="2">Step 2: Travel Details</option>
                                        </select>
                                    </div>
                                    {sectionDraft.id === null && (
                                        <div className="form-text mt-2">
                                            The section is switched on for this visa straight away. Add its fields next; they show in this visa's application form once saved.
                                        </div>
                                    )}
                                </div>
                                <div className="modal-footer">
                                    <button type="button" className="btn btn-outline-secondary" onClick={() => setSectionDraft(null)} disabled={savingSection}>Cancel</button>
                                    <button type="submit" className="btn btn-primary" disabled={savingSection}>
                                        {savingSection ? 'Saving…' : sectionDraft.id === null ? 'Add Section' : 'Save Section'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                    <div className="modal-backdrop fade show"></div>
                </>
            )}
        </div>
    );
}

function FieldEditor({ visaUid, draft, sectionName, fieldTypes, followUpTypes, onClose, onSaved }: {
    visaUid: string;
    draft: FieldDraft;
    sectionName: string;
    fieldTypes: Record<string, string>;
    followUpTypes: Record<string, string>;
    onClose: () => void;
    onSaved: (field: ConfigField) => void;
}) {
    const editing = draft.mode === 'edit' ? draft.field : null;
    const [name, setName] = useState(editing?.field_name ?? '');
    const [type, setType] = useState(editing?.field_type ?? 'text');
    const [optionsText, setOptionsText] = useState((editing?.options ?? []).join('\n'));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const needsOptions = CHOICE_TYPES.includes(type);

    // Yes / No: "Ask for more details" opens a follow-up section on the chosen answer
    const [askMore, setAskMore] = useState(!!editing?.follow_up);
    const [followUp, setFollowUp] = useState<FollowUp>(editing?.follow_up?.fields?.length ? editing.follow_up : newFollowUp());
    // Declaration: what the applicant accepts
    const [declarationText, setDeclarationText] = useState(
        editing?.declaration ?? 'I hereby declare that the information given in this application is true and correct to the best of my knowledge.',
    );
    const save = async () => {
        if (type === 'yesno' && askMore && !followUpNamed(followUp)) {
            setErrors({ follow_up: 'Every follow-up field needs a name.' });
            return;
        }
        if (type === 'yesno' && askMore && !followUpHasOptions(followUp)) {
            setErrors({ follow_up: 'Add the options (one per line) for each follow-up Dropdown, Radio Buttons or Checkboxes.' });
            return;
        }
        setSaving(true);
        setErrors({});
        const body = {
            field_name: name.trim(),
            field_type: type,
            options: needsOptions ? optionsText.split('\n').map((o) => o.trim()).filter(Boolean) : [],
            follow_up: type === 'yesno' && askMore ? cleanFollowUp(followUp) : null,
            declaration_text: type === 'declaration' ? declarationText.trim() : null,
            ...(draft.mode === 'add' && { visa_section_id: draft.sectionId }),
        };
        try {
            const response = draft.mode === 'add'
                ? await axios.post(`/admin/visa-services/${visaUid}/fields/new`, body)
                : await axios.put(`/admin/visa-services/${visaUid}/fields/${draft.field.id}/definition`, body);
            onSaved(response.data.field);
        } catch (error: any) {
            const found = error?.response?.data?.errors as Record<string, string[]> | undefined;
            setErrors(found
                ? Object.fromEntries(Object.entries(found).map(([key, messages]) => [key.split('.')[0], messages[0]]))
                : { field_name: 'Could not save the field. Please try again.' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} role="dialog" aria-modal="true" onClick={onClose}>
            <div className={`modal-dialog ${type === 'yesno' && askMore ? 'modal-lg' : ''}`} onClick={(e) => e.stopPropagation()}>
                <div className="modal-content">
                    <div className="modal-header">
                        <h5 className="modal-title">{draft.mode === 'add' ? `Add Field to ${sectionName}` : 'Edit Field'}</h5>
                        <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
                    </div>
                    <div className="modal-body">
                        <div className="mb-3">
                            <label className="form-label">Field Name</label>
                            <input
                                type="text"
                                className={`form-control ${errors.field_name ? 'is-invalid' : ''}`}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Previous Name"
                                autoFocus
                            />
                            {errors.field_name && <div className="invalid-feedback d-block">{errors.field_name}</div>}
                        </div>
                        <div className="mb-3">
                            <label className="form-label">Field Type</label>
                            <select className={`form-select ${errors.field_type ? 'is-invalid' : ''}`} value={type} onChange={(e) => setType(e.target.value)}>
                                {Object.entries(fieldTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                            {errors.field_type && <div className="invalid-feedback d-block">{errors.field_type}</div>}
                        </div>
                        {needsOptions && (
                            <div className="mb-3">
                                <label className="form-label">Options <small className="text-muted">(one per line)</small></label>
                                <textarea
                                    className={`form-control ${errors.options ? 'is-invalid' : ''}`}
                                    rows={4}
                                    value={optionsText}
                                    onChange={(e) => setOptionsText(e.target.value)}
                                    placeholder={'Option 1\nOption 2'}
                                />
                                {errors.options && <div className="invalid-feedback d-block">{errors.options}</div>}
                            </div>
                        )}
                        {type === 'declaration' && (
                            <div className="mb-3">
                                <label className="form-label">Declaration text</label>
                                <textarea
                                    className={`form-control ${errors.declaration_text ? 'is-invalid' : ''}`}
                                    rows={4}
                                    maxLength={5000}
                                    value={declarationText}
                                    onChange={(e) => setDeclarationText(e.target.value)}
                                    placeholder="I hereby declare that…"
                                />
                                {errors.declaration_text && <div className="invalid-feedback d-block">{errors.declaration_text}</div>}
                                <small className="text-muted d-block mt-1">
                                    <i className="fa fa-info-circle me-1"></i>
                                    The applicant reads this and ticks "I accept". Mark the field Required so the form can't be submitted without it.
                                </small>
                            </div>
                        )}
                        {type === 'country' && (
                            <small className="text-muted d-block mb-3">
                                <i className="fa fa-globe me-1"></i>
                                The applicant picks from the country list (Countries), with flags.
                            </small>
                        )}
                        {type === 'yesno' && (
                            <div className="mb-3 border rounded p-3" style={{ background: '#f8f9fc' }}>
                                <div className="form-check form-switch mb-0">
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        id="follow-up-switch"
                                        checked={askMore}
                                        onChange={(e) => setAskMore(e.target.checked)}
                                    />
                                    <label className="form-check-label fw-semibold" htmlFor="follow-up-switch">Ask for more details (e.g. a reason)</label>
                                </div>
                                {askMore && (
                                    <>
                                        <FollowUpEditor
                                            value={followUp}
                                            onChange={setFollowUp}
                                            followUpTypes={followUpTypes}
                                            level={1}
                                            showErrors={!!errors.follow_up}
                                        />
                                        {errors.follow_up && <div className="invalid-feedback d-block">{errors.follow_up}</div>}
                                    </>
                                )}
                            </div>
                        )}
                        {editing && (
                            <small className="text-muted d-block">
                                <i className="fa fa-info-circle me-1"></i>
                                Fields are shared: the new name and type apply to every visa that uses this field.
                            </small>
                        )}
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                            {saving ? 'Saving…' : draft.mode === 'add' ? 'Add Field' : 'Save Field'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/**
 * A follow-up section: which answer opens it and its fields. A Yes / No field
 * here can ask for more details of its own — the same editor, one level in.
 */
function FollowUpEditor({ value, onChange, followUpTypes, level, showErrors }: {
    value: FollowUp;
    onChange: (value: FollowUp) => void;
    followUpTypes: Record<string, string>;
    level: number;
    showErrors: boolean;
}) {
    const patch = (index: number, changes: Partial<FollowUpField>) =>
        onChange({ ...value, fields: value.fields.map((f, i) => (i === index ? { ...f, ...changes } : f)) });
    // The last level can't open another section, so no Yes / No there
    const types = Object.entries(followUpTypes).filter(([type]) => level < FOLLOW_UP_DEPTH || type !== 'yesno');

    return (
        <>
            <div className="d-flex align-items-center gap-2 mt-3 mb-3 small">
                <span>Show these fields when the answer is</span>
                <select className="form-select form-select-sm" style={{ width: 110 }} value={value.show_when} onChange={(e) => onChange({ ...value, show_when: e.target.value as 'Yes' | 'No' })}>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                </select>
            </div>
            <div className="d-flex flex-column gap-2">
                {value.fields.map((f, index) => (
                    <div key={index}>
                        <div className="d-flex gap-2 align-items-center">
                            <input
                                type="text"
                                className={`form-control form-control-sm ${showErrors && !f.name.trim() ? 'is-invalid' : ''}`}
                                placeholder="Field name, e.g. Reason"
                                value={f.name}
                                maxLength={255}
                                onChange={(e) => patch(index, { name: e.target.value })}
                            />
                            <select
                                className="form-select form-select-sm"
                                style={{ width: 200, flexShrink: 0 }}
                                value={types.some(([type]) => type === f.type) ? f.type : 'text'}
                                onChange={(e) => patch(index, { type: e.target.value })}
                            >
                                {types.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                            </select>
                            <label className="d-flex align-items-center gap-1 mb-0 small text-muted text-nowrap">
                                <input
                                    type="checkbox"
                                    className="form-check-input mt-0"
                                    checked={f.required}
                                    onChange={(e) => patch(index, { required: e.target.checked })}
                                />
                                Required
                            </label>
                            <button
                                type="button"
                                className="btn btn-outline-danger btn-sm"
                                onClick={() => onChange({ ...value, fields: value.fields.filter((_, i) => i !== index) })}
                                disabled={value.fields.length === 1}
                                title="Remove field"
                            >
                                <i className="fa fa-trash"></i>
                            </button>
                        </div>

                        {/* Dropdown / radio / checkboxes: the choices, one per line */}
                        {CHOICE_TYPES.includes(f.type) && (
                            <div className="mt-2 ms-3">
                                <textarea
                                    className={`form-control form-control-sm ${showErrors && !(f.options ?? []).some((o) => o.trim()) ? 'is-invalid' : ''}`}
                                    rows={3}
                                    placeholder={'Options, one per line, e.g.\nBusiness\nTourism\nFamily visit'}
                                    value={(f.options ?? []).join('\n')}
                                    onChange={(e) => patch(index, { options: e.target.value.split('\n') })}
                                />
                                <div className="form-text mt-1">{fieldTypeHint(f.type)} options, one per line.</div>
                            </div>
                        )}

                        {/* Declaration: the text the applicant accepts with a tick */}
                        {f.type === 'declaration' && (
                            <div className="mt-2 ms-3">
                                <textarea
                                    className="form-control form-control-sm"
                                    rows={2}
                                    placeholder={DEFAULT_DECLARATION}
                                    value={f.text ?? ''}
                                    onChange={(e) => patch(index, { text: e.target.value })}
                                />
                                <div className="form-text mt-1">The applicant ticks "I accept" under this text.</div>
                            </div>
                        )}

                        {/* A Yes / No here: ask for more details on its answer too */}
                        {f.type === 'yesno' && level < FOLLOW_UP_DEPTH && (
                            <div className="mt-2 ms-3 ps-3 py-2 pe-2 rounded" style={{ borderLeft: '3px solid #452B90', background: '#fff' }}>
                                <div className="form-check form-switch mb-0">
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        id={`follow-up-${level}-${index}`}
                                        checked={!!f.follow_up}
                                        onChange={(e) => patch(index, { follow_up: e.target.checked ? newFollowUp() : null })}
                                    />
                                    <label className="form-check-label small fw-semibold" htmlFor={`follow-up-${level}-${index}`}>
                                        Ask for more details on "{f.name.trim() || 'this question'}"
                                    </label>
                                </div>
                                {f.follow_up && (
                                    <FollowUpEditor
                                        value={f.follow_up}
                                        onChange={(nested) => patch(index, { follow_up: nested })}
                                        followUpTypes={followUpTypes}
                                        level={level + 1}
                                        showErrors={showErrors}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <button
                type="button"
                className="btn btn-link btn-sm px-0 mt-2"
                onClick={() => onChange({ ...value, fields: [...value.fields, { name: '', type: 'text', required: false }] })}
                disabled={value.fields.length >= 20}
            >
                <i className="fa fa-plus me-1"></i>Add another field
            </button>
        </>
    );
}
