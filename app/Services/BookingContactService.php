<?php

namespace App\Services;

use App\Mail\BookingReplyMail;
use App\Models\Agency;
use App\Models\AgencyUser;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\BookingForward;
use App\Models\BookingReply;
use App\Models\StaffNotification;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * The booking page's "Reply by Email" (to the customer, with attachments) and
 * "Forward" (to staff who are checked in now, with a notification in the bell).
 */
class BookingContactService
{
    public function __construct(
        protected AttendanceService $attendance,
        protected DocumentSignService $signService,
    ) {
    }

    /** False when emails are only written to the log file (no mail server set up) */
    public function mailIsLive(): bool
    {
        return ! in_array(config('mail.default'), ['log', 'array'], true);
    }

    /**
     * Emails the customer, then saves the reply. If sending fails, nothing is saved.
     *
     * @param  UploadedFile[]  $files
     */
    public function reply(Booking $booking, string $subject, string $message, array $files): BookingReply
    {
        $attachments = [];
        try {
            foreach ($files as $file) {
                $attachments[] = [
                    'name' => $file->getClientOriginalName(),
                    'path' => $file->store("booking-replies/{$booking->id}", 'local'),
                    'size' => $file->getSize(),
                ];
            }

            $reply = new BookingReply([
                'booking_id' => $booking->id,
                'to_email' => $booking->email,
                'subject' => $subject,
                'message' => $message,
                'attachments' => $attachments,
                'sent_by_name' => $this->attendance->currentPrincipal()?->name,
            ]);

            Mail::to($booking->email, $booking->first_name)
                ->send(new BookingReplyMail($reply, $this->signService->brandingFor($booking->owner), $booking->first_name));
        } catch (\Throwable $e) {
            Storage::disk('local')->delete(array_column($attachments, 'path'));

            throw $e;
        }

        $reply->save();

        return $reply;
    }

    /** The booking's own staff (its agency's, or the main site's) who are checked in now */
    public function presentStaff(Booking $booking): Collection
    {
        $ofAgency = $booking->owner_type === Agency::class;
        $me = $this->attendance->currentPrincipal();

        return Attendance::with('staffable')
            ->where('staffable_type', $ofAgency ? AgencyUser::class : User::class)
            ->whereNotNull('checked_in_at')
            ->whereNull('checked_out_at')
            ->whereDate('date', '>=', today()->subDay())
            ->get()
            ->filter(function (Attendance $a) use ($booking, $ofAgency, $me) {
                $staff = $a->staffable;
                if (! $staff || ! $this->attendance->isStaff($staff) || $staff->is($me)) {
                    return false;
                }
                if ($ofAgency && ((int) $staff->agency_id !== (int) $booking->owner_id || $staff->status !== 'active')) {
                    return false;
                }

                // Yesterday's check-in counts only while a night shift is still running
                return $a->date->isToday() || (bool) $this->attendance->deadlineFor($staff, $a)?->isFuture();
            })
            ->map(fn (Attendance $a) => $a->staffable)
            ->unique('id')
            ->sortBy('name')
            ->values();
    }

    /** Forwards the booking to the chosen staff and notifies each of them */
    public function forward(Booking $booking, array $staffIds, ?string $note): Collection
    {
        $staff = $this->presentStaff($booking)->whereIn('id', $staffIds)->values();
        if ($staff->count() !== count(array_unique($staffIds))) {
            throw ValidationException::withMessages(['staff' => 'Someone you chose has checked out. Please choose again.']);
        }

        $by = $this->attendance->currentPrincipal()?->name;
        $customer = $booking->first_name ?: 'a customer';

        return DB::transaction(fn () => $staff->map(function (User|AgencyUser $person) use ($booking, $note, $by, $customer) {
            StaffNotification::create([
                'recipient_type' => get_class($person),
                'recipient_id' => $person->id,
                'title' => ucfirst((string) $booking->type) . " booking from {$customer} forwarded to you",
                'body' => trim(($by ? "By {$by}" : '') . ($note ? ": {$note}" : ''), ': '),
                'url' => "/admin/bookings/{$booking->uid}",
            ]);

            return BookingForward::create([
                'booking_id' => $booking->id,
                'staff_type' => get_class($person),
                'staff_id' => $person->id,
                'staff_name' => $person->name,
                'forwarded_by_name' => $by,
                'note' => $note,
            ]);
        }));
    }
}
