<?php

namespace App\Services;

use App\Models\Agency;
use App\Models\BookingMessage;
use App\Models\Client;
use App\Models\ServiceBooking;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Conversation on a service booking (any service: visa, flight, hotel…)
 * between the superadmin, the agency and the client.
 *
 * - The agency talks on its own bookings; the superadmin on any agency's
 *   booking (and its own); the client on its own bookings, in its portal.
 * - The client never sees who on the superadmin side wrote: every message
 *   that isn't theirs shows under the agency's name.
 * - Each sender edits and deletes only their own messages; a message has
 *   text and / or one file.
 */
class BookingMessageService
{
    private const DISK = 'local';

    public function __construct(protected ContactInfoService $contactInfoService)
    {
    }

    // ─── Who is talking ──────────────────────────────────────────────────────

    /** The signed-in sender on the admin side: [role, actor] (the agency, or the superadmin side). */
    public function adminViewer(): array
    {
        if ($agencyUser = Auth::guard('agency')->user()) {
            return [BookingMessage::ROLE_AGENCY, $agencyUser];
        }

        return [BookingMessage::ROLE_ADMIN, Auth::guard('web')->user()];
    }

    /** A booking the admin side may talk on: its own, or (the superadmin) an agency's. */
    public function findForAdmin(string $uid): ServiceBooking
    {
        $owner = $this->contactInfoService->currentOwner();
        // The superadmin, or its staff with "visa.view": agencies' bookings too
        $isSuperadmin = VisaApplicationService::isAdminSide('view');

        return ServiceBooking::where('uid', $uid)
            ->where(function ($q) use ($owner, $isSuperadmin) {
                $q->where(fn ($o) => $o->where('owner_type', $owner ? get_class($owner) : null)->where('owner_id', $owner?->id));
                if ($isSuperadmin) {
                    $q->orWhere('owner_type', Agency::class);
                }
            })
            ->whereNull('details->b2b')
            ->firstOrFail();
    }

    /** A booking of the signed-in client (with its agency). */
    public function findForClient(?Client $client, string $uid): ServiceBooking
    {
        abort_unless($client, 403);

        return ServiceBooking::where('uid', $uid)
            ->where('client_id', $client->id)
            ->where('owner_type', $client->owner_type)
            ->where('owner_id', $client->owner_id)
            ->firstOrFail();
    }

    /** Real time: whether this signed-in user may listen on the booking's channel. */
    public function canListen($user, string $uid): bool
    {
        try {
            $user instanceof Client ? $this->findForClient($user, $uid) : $this->findForAdmin($uid);

            return true;
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException|\Symfony\Component\HttpKernel\Exception\HttpException) {
            return false;
        }
    }

    /**
     * Tells every open conversation of the booking to reload (Pusher). A
     * Pusher problem (e.g. no keys set) never stops the message itself: the
     * page still picks it up on its next check.
     */
    private function notify(ServiceBooking $booking): void
    {
        if (config('broadcasting.default') !== 'pusher' || ! config('broadcasting.connections.pusher.key')) {
            return;
        }
        rescue(fn () => broadcast(new \App\Events\BookingMessagesChanged($booking->uid)), null, true);
    }

    // ─── Messages ────────────────────────────────────────────────────────────

    /** The booking's messages, oldest first, as this viewer sees them. */
    public function forViewer(ServiceBooking $booking, string $role, ?object $actor): array
    {
        $agencyName = $this->agencyName($booking);

        return BookingMessage::where('service_booking_id', $booking->id)
            ->orderBy('id')
            ->get()
            ->map(fn (BookingMessage $m) => $this->present($m, $role, $actor, $agencyName))
            ->all();
    }

    public function send(ServiceBooking $booking, string $role, ?object $actor, ?string $body, ?UploadedFile $file): BookingMessage
    {
        $body = $this->cleanBody($body);
        if ($body === null && ! $file) {
            throw ValidationException::withMessages(['body' => 'Write a message or attach a file.']);
        }

        $message = new BookingMessage([
            'service_booking_id' => $booking->id,
            'sender_role' => $role,
            'sender_type' => $actor ? get_class($actor) : null,
            'sender_id' => $actor?->id,
            'sender_name' => $this->actorName($actor, $role, $booking),
            'body' => $body,
        ]);
        if ($file) {
            $this->attach($message, $booking, $file);
        }
        $message->save();
        $this->notify($booking);

        return $message;
    }

    /**
     * Edits one's own message: new text, a new file (replaces the old one),
     * or the file removed. It must keep text or a file.
     */
    public function update(ServiceBooking $booking, int $id, ?object $actor, ?string $body, ?UploadedFile $file, bool $removeFile): BookingMessage
    {
        $message = $this->findOwn($booking, $id, $actor);
        $body = $this->cleanBody($body);
        $keepsFile = $file || ($message->file_path && ! $removeFile);
        if ($body === null && ! $keepsFile) {
            throw ValidationException::withMessages(['body' => 'A message needs text or a file.']);
        }

        if (($file || $removeFile) && $message->file_path) {
            Storage::disk(self::DISK)->delete($message->file_path);
            $message->fill(['file_path' => null, 'file_name' => null, 'mime_type' => null, 'file_size' => null]);
        }
        if ($file) {
            $this->attach($message, $booking, $file);
        }
        $message->body = $body;
        $message->edited_at = now();
        $message->save();
        $this->notify($booking);

        return $message;
    }

    public function delete(ServiceBooking $booking, int $id, ?object $actor): void
    {
        $message = $this->findOwn($booking, $id, $actor);
        if ($message->file_path) {
            Storage::disk(self::DISK)->delete($message->file_path);
        }
        $message->delete();
        $this->notify($booking);
    }

    /** A message's file, for opening / downloading (anyone in the conversation). */
    public function file(ServiceBooking $booking, int $id)
    {
        $message = BookingMessage::where('service_booking_id', $booking->id)->whereNotNull('file_path')->findOrFail($id);
        abort_unless(Storage::disk(self::DISK)->exists($message->file_path), 404);

        return Storage::disk(self::DISK)->response($message->file_path, $message->file_name);
    }

    // ─── Helpers ─────────────────────────────────────────────────────────────

    /**
     * One message for this viewer. The client sees every message that isn't
     * theirs under the agency's name only; the agency and the superadmin see
     * who wrote it, tagged Self / Agency / Superadmin / Client.
     */
    private function present(BookingMessage $m, string $role, ?object $actor, string $agencyName): array
    {
        $mine = $actor && $m->sender_type === get_class($actor) && (int) $m->sender_id === (int) $actor->id;

        if ($role === BookingMessage::ROLE_CLIENT) {
            $name = $m->sender_role === BookingMessage::ROLE_CLIENT ? ($mine ? 'You' : ($m->sender_name ?: 'Client')) : $agencyName;
            $tag = $mine ? 'Self' : ($m->sender_role === BookingMessage::ROLE_CLIENT ? 'Client' : 'Agency');
        } else {
            $name = $mine ? 'You' : ($m->sender_name ?: ucfirst($m->sender_role));
            $tag = $mine ? 'Self' : match ($m->sender_role) {
                BookingMessage::ROLE_ADMIN => 'Superadmin',
                BookingMessage::ROLE_AGENCY => 'Agency',
                default => 'Client',
            };
            // The superadmin sees which agency wrote
            if (! $mine && $m->sender_role === BookingMessage::ROLE_AGENCY && $role === BookingMessage::ROLE_ADMIN
                && mb_strtolower((string) $m->sender_name) !== mb_strtolower($agencyName)) {
                $name = trim(($m->sender_name ?: '') . ' · ' . $agencyName, ' ·');
            }
        }

        return [
            'id' => $m->id,
            'name' => $name,
            'tag' => $tag,
            'role' => $m->sender_role,
            'mine' => $mine,
            'body' => $m->body,
            'file' => $m->file_path ? [
                'name' => $m->file_name,
                'mime_type' => $m->mime_type,
                'size' => $m->file_size,
            ] : null,
            'created_at' => $m->created_at?->toIso8601String(),
            'edited_at' => $m->edited_at?->toIso8601String(),
        ];
    }

    /** The name the client sees for the agency side: the booking's agency (the company, on the superadmin's own bookings). */
    private function agencyName(ServiceBooking $booking): string
    {
        $booking->loadMissing('owner');

        return $booking->owner instanceof Agency
            ? ($booking->owner->agency_name ?: 'Agency')
            : (string) config('app.name', 'Agency');
    }

    private function actorName(?object $actor, string $role, ServiceBooking $booking): string
    {
        $name = $actor?->name ?? null;

        return $name ?: ($role === BookingMessage::ROLE_AGENCY ? $this->agencyName($booking) : ucfirst($role));
    }

    private function findOwn(ServiceBooking $booking, int $id, ?object $actor): BookingMessage
    {
        abort_unless($actor, 403);

        return BookingMessage::where('service_booking_id', $booking->id)
            ->where('sender_type', get_class($actor))
            ->where('sender_id', $actor->id)
            ->findOrFail($id);
    }

    private function attach(BookingMessage $message, ServiceBooking $booking, UploadedFile $file): void
    {
        $message->fill([
            'file_path' => $file->store("booking-messages/{$booking->uid}", self::DISK),
            'file_name' => mb_substr($file->getClientOriginalName(), 0, 255),
            'mime_type' => $file->getClientMimeType(),
            'file_size' => $file->getSize(),
        ]);
    }

    private function cleanBody(?string $body): ?string
    {
        $body = trim((string) $body);

        return $body === '' ? null : $body;
    }
}
