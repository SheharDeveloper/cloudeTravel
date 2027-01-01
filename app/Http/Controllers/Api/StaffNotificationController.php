<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StaffNotification;
use App\Services\AttendanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The bell at the top of the admin pages: the signed-in person's own notifications */
class StaffNotificationController extends Controller
{
    public function __construct(protected AttendanceService $attendance)
    {
    }

    public function index(): JsonResponse
    {
        $me = $this->attendance->currentPrincipal();

        return response()->json([
            'unread' => StaffNotification::for($me)->whereNull('read_at')->count(),
            'notifications' => StaffNotification::for($me)->latest('id')->limit(20)
                ->get(['id', 'title', 'body', 'url', 'read_at', 'created_at']),
        ]);
    }

    /** Marks one (id) or all of them as read */
    public function read(Request $request): JsonResponse
    {
        $id = $request->validate(['id' => 'nullable|integer'])['id'] ?? null;

        StaffNotification::for($this->attendance->currentPrincipal())
            ->whereNull('read_at')
            ->when($id, fn ($query) => $query->whereKey($id))
            ->update(['read_at' => now()]);

        return $this->index();
    }
}
