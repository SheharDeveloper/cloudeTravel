<?php

namespace App\Http\Controllers;

use App\Models\BookingMessage;
use App\Models\ServiceBooking;
use App\Services\BookingMessageService;
use App\Services\ClientPortalService;
use Illuminate\Http\Request;

/**
 * Conversation on a service booking (JSON): the agency / superadmin side under
 * /admin/service-bookings/{uid}/messages, the client under
 * /client/bookings/{uid}/messages.
 */
class BookingMessageController extends Controller
{
    private const FILE_RULE = 'nullable|file|max:20480|mimes:pdf,jpg,jpeg,png,webp,gif,doc,docx,xls,xlsx,txt';

    public function __construct(
        protected BookingMessageService $messages,
        protected ClientPortalService $portal,
    ) {
    }

    // ─── Agency / superadmin ─────────────────────────────────────────────────

    public function index(string $uid)
    {
        return $this->list($this->messages->findForAdmin($uid), ...$this->messages->adminViewer());
    }

    public function store(Request $request, string $uid)
    {
        $booking = $this->messages->findForAdmin($uid);
        [$role, $actor] = $this->messages->adminViewer();

        return $this->doStore($request, $booking, $role, $actor);
    }

    public function update(Request $request, string $uid, int $message)
    {
        $booking = $this->messages->findForAdmin($uid);
        [$role, $actor] = $this->messages->adminViewer();

        return $this->doUpdate($request, $booking, $message, $role, $actor);
    }

    public function destroy(string $uid, int $message)
    {
        $booking = $this->messages->findForAdmin($uid);
        [$role, $actor] = $this->messages->adminViewer();
        $this->messages->delete($booking, $message, $actor);

        return $this->list($booking, $role, $actor);
    }

    public function file(string $uid, int $message)
    {
        return $this->messages->file($this->messages->findForAdmin($uid), $message);
    }

    // ─── Client portal ───────────────────────────────────────────────────────

    public function clientIndex(Request $request, string $uid)
    {
        $client = $this->portal->currentClient($request);

        return $this->list($this->messages->findForClient($client, $uid), BookingMessage::ROLE_CLIENT, $client);
    }

    public function clientStore(Request $request, string $uid)
    {
        $client = $this->portal->currentClient($request);

        return $this->doStore($request, $this->messages->findForClient($client, $uid), BookingMessage::ROLE_CLIENT, $client);
    }

    public function clientUpdate(Request $request, string $uid, int $message)
    {
        $client = $this->portal->currentClient($request);

        return $this->doUpdate($request, $this->messages->findForClient($client, $uid), $message, BookingMessage::ROLE_CLIENT, $client);
    }

    public function clientDestroy(Request $request, string $uid, int $message)
    {
        $client = $this->portal->currentClient($request);
        $booking = $this->messages->findForClient($client, $uid);
        $this->messages->delete($booking, $message, $client);

        return $this->list($booking, BookingMessage::ROLE_CLIENT, $client);
    }

    public function clientFile(Request $request, string $uid, int $message)
    {
        return $this->messages->file($this->messages->findForClient($this->portal->currentClient($request), $uid), $message);
    }

    // ─── Shared ──────────────────────────────────────────────────────────────

    private function doStore(Request $request, ServiceBooking $booking, string $role, ?object $actor)
    {
        $validated = $this->validated($request);
        $this->messages->send($booking, $role, $actor, $validated['body'] ?? null, $request->file('file'));

        return $this->list($booking, $role, $actor);
    }

    private function doUpdate(Request $request, ServiceBooking $booking, int $id, string $role, ?object $actor)
    {
        $validated = $this->validated($request) + $request->validate(['remove_file' => 'nullable|boolean']);
        $this->messages->update($booking, $id, $actor, $validated['body'] ?? null, $request->file('file'), (bool) ($validated['remove_file'] ?? false));

        return $this->list($booking, $role, $actor);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'body' => 'nullable|string|max:5000',
            'file' => self::FILE_RULE,
        ], [
            'file.max' => 'The file may be up to 20 MB.',
            'file.mimes' => 'Attach a PDF, image, Word, Excel or text file.',
        ]);
    }

    private function list(ServiceBooking $booking, string $role, ?object $actor)
    {
        return response()->json(['messages' => $this->messages->forViewer($booking, $role, $actor)]);
    }
}
