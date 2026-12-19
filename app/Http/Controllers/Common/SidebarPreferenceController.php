<?php

namespace App\Http\Controllers\Common;

use App\Http\Controllers\Controller;
use App\Services\SidebarPreferenceService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Saves the signed-in person's own sidebar arrangement (topbar "Arrange sidebar") */
class SidebarPreferenceController extends Controller
{
    public function __construct(protected SidebarPreferenceService $prefs) {}

    public function update(Request $request)
    {
        $data = $request->validate([
            'menu' => ['required', Rule::in(SidebarPreferenceService::MENUS)],
            'hidden' => 'present|array|max:300',
            'hidden.*' => 'string|max:255',
            'order' => 'present|array|max:300',
            'order.*' => 'string|max:255',
        ]);

        $this->prefs->save($data['menu'], $data['hidden'] ?? [], $data['order'] ?? []);

        return back()->with('success', 'Sidebar arrangement saved.');
    }
}
