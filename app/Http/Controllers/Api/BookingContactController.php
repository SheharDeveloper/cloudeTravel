<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingForward;
use App\Models\BookingReply;
use App\Services\BookingContactService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** Booking page: "Reply by Email" and "Forward" */
class BookingContactController extends Controller
{
    public function __construct(protected BookingContactService $service)
    {
    }

    /** The emails sent, who the booking was forwarded to, and the staff present now */
    public function index(Booking $booking): JsonResponse
    {
        $this->authorizeViewer($booking);

        return response()->json([
            'mail_live' => $this->service->mailIsLive(),
            'replies' => $booking->replies()->latest('id')->get()->map(fn (BookingReply $r) => $this->replyRow($r)),
            'forwards' => $booking->forwards()->latest('id')->get()->map(fn (BookingForward $f) => $this->forwardRow($f)),
            'staff' => $this->service->presentStaff($booking)->map(fn ($s) => ['id' => $s->id, 'name' => $s->name]),
        ]);
    }

    public function reply(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeViewer($booking);
        $data = $request->validate([
            'subject' => 'required|string|max:200',
            'message' => 'required|string|max:10000',
            'attachments' => 'nullable|array|max:5',
            'attachments.*' => 'file|max:10240|mimes:pdf,doc,docx,jpg,jpeg,png,webp',
        ], [
            'attachments.max' => 'You can attach up to 5 files.',
            'attachments.*.max' => 'Each file can be up to 10 MB.',
            'attachments.*.mimes' => 'Only PDF, Word and image files can be attached.',
            'attachments.*.uploaded' => 'A file could not be uploaded. It may be too large for the server.',
        ]);

        try {
            $reply = $this->service->reply($booking, $data['subject'], $data['message'], $request->file('attachments', []));
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['message' => 'The email could not be sent. Please check the email settings and try again.'], 502);
        }

        return response()->json(['reply' => $this->replyRow($reply), 'mail_live' => $this->service->mailIsLive()], 201);
    }

    /** A file sent with a reply */
    public function attachment(Booking $booking, BookingReply $reply, int $index)
    {
        $this->authorizeViewer($booking);
        $file = $reply->attachments[$index] ?? null;
        abort_unless($reply->booking_id === $booking->id && $file && Storage::disk('local')->exists($file['path']), 404);

        return Storage::disk('local')->download($file['path'], $file['name']);
    }

    public function forward(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeViewer($booking);
        $data = $request->validate([
            'staff' => 'required|array|min:1',
            'staff.*' => 'integer|distinct',
            'note' => 'nullable|string|max:1000',
        ], ['staff.required' => 'Choose at least one staff member.']);

        $forwards = $this->service->forward($booking, $data['staff'], $data['note'] ?? null);

        return response()->json(['forwards' => $forwards->map(fn (BookingForward $f) => $this->forwardRow($f))], 201);
    }

    private function replyRow(BookingReply $r): array
    {
        return [
            'id' => $r->id,
            'to_email' => $r->to_email,
            'subject' => $r->subject,
            'message' => $r->message,
            'attachments' => array_column($r->attachments ?? [], 'name'),
            'sent_by_name' => $r->sent_by_name,
            'created_at' => $r->created_at,
        ];
    }

    private function forwardRow(BookingForward $f): array
    {
        return $f->only(['id', 'staff_name', 'forwarded_by_name', 'note', 'created_at']);
    }

    private function authorizeViewer(Booking $booking): void
    {
        abort_unless(Booking::visibleToViewer()->whereKey($booking->id)->exists(), 404);
    }
}
