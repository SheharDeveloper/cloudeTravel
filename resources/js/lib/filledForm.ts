import axios from 'axios';
import { fillPdf, type CustomText, type FormEdits, type PdfFormField } from '@/lib/pdfFormFill';

/**
 * An assigned PDF form filled for one application, exactly as the Form tab's
 * Download makes it: the client's details, photo, and the latest edits / added
 * texts saved for this application.
 */
export async function buildFilledForm(applicationUid: string, form: { uid: string; fields: PdfFormField[] }) {
    const base = `/admin/visa-applications/${applicationUid}`;
    const [values, edits, pdf] = await Promise.all([
        axios.get(`${base}/form-values`),
        axios.get(`${base}/pdf-forms/${form.uid}/edits`),
        fetch(`/admin/pdf-forms/${form.uid}/file`, { credentials: 'same-origin' }),
    ]);
    if (!pdf.ok) throw new Error('The form PDF could not be loaded.');

    return fillPdf(
        await pdf.arrayBuffer(),
        form.fields,
        values.data.values as Record<string, string>,
        (edits.data.edits ?? {}) as FormEdits,
        (edits.data.custom ?? []) as CustomText[],
        (values.data.images ?? {}) as Record<string, string>,
    );
}
