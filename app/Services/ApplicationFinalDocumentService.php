<?php

namespace App\Services;

use App\Models\ApplicationFinalDocument;
use App\Models\BookingApplication;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Final Document: the superadmin uploads the application's final documents
 * (e.g. the issued visa) once it reaches the "Final Document" status. Kept
 * privately; a copy of each goes in the client's Documents, in the
 * application's folder, like the requested documents.
 */
class ApplicationFinalDocumentService
{
    private const DISK = 'local';

    public function __construct(protected ApplicationDocumentService $documents)
    {
    }

    /** The application's final documents, for the Final Document tab. */
    public function forApplication(BookingApplication $application): array
    {
        return ApplicationFinalDocument::where('booking_application_id', $application->id)
            ->orderBy('id')
            ->get()
            ->map(fn (ApplicationFinalDocument $d) => [
                'id' => $d->id,
                'document_name' => $d->document_name ?: pathinfo($d->file_name, PATHINFO_FILENAME),
                'file_name' => $d->file_name,
                'mime_type' => $d->mime_type,
                'file_size' => $d->file_size,
                'uploaded_at' => $d->created_at?->toIso8601String(),
            ])
            ->all();
    }

    /**
     * Uploads one document under the name the superadmin gave it.
     */
    public function upload(BookingApplication $application, string $documentName, UploadedFile $file, ?object $actor): void
    {
        $documentName = trim($documentName);
        $name = mb_substr($file->getClientOriginalName(), 0, 255);

        $document = ApplicationFinalDocument::create([
            'booking_application_id' => $application->id,
            'document_name' => $documentName,
            'file_path' => $file->store("application-final/{$application->uid}", self::DISK),
            'file_name' => $name,
            'mime_type' => $file->getClientMimeType(),
            'file_size' => $file->getSize(),
            'uploaded_by_type' => $actor ? get_class($actor) : null,
            'uploaded_by_id' => $actor?->id,
        ]);
        // The client's copy goes under the document's name
        $copyId = $this->documents->copyFileToClient($application, $document->file_path, $name, 'Final Document - ' . $documentName);
        $document->update(['client_document_id' => $copyId]);
    }

    public function delete(BookingApplication $application, int $id): void
    {
        $document = $this->find($application, $id);
        Storage::disk(self::DISK)->delete($document->file_path);
        $this->documents->removeClientCopy($document->client_document_id);
        $document->delete();
    }

    /** One final document, for viewing / downloading. */
    public function find(BookingApplication $application, int $id): ApplicationFinalDocument
    {
        $document = ApplicationFinalDocument::where('booking_application_id', $application->id)->findOrFail($id);
        abort_unless(Storage::disk(self::DISK)->exists($document->file_path), 404);

        return $document;
    }

    public function disk(): string
    {
        return self::DISK;
    }
}
