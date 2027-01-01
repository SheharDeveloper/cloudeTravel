<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Services\HeroImageService;
use App\Services\SettingsService;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Hero Images (Inertia): the home page slider's images of the signed-in
 * agency (or the superadmin). High-resolution images are kept as uploaded
 * (up to 20 MB). The public site still reads them from GET /api/hero-images.
 */
class HeroImageController extends Controller
{
    /** Up to 20 MB, kept at full quality */
    private const IMAGE_RULE = 'file|mimes:jpeg,jpg,png,webp,gif|max:20480';

    private const MESSAGES = [
        'image_url.required' => 'Choose an image to upload.',
        'image_url.max' => 'The image may be up to 20 MB.',
        'image_url.mimes' => 'Upload a JPG, PNG, WEBP or GIF image.',
        'image_url.uploaded' => 'The image could not be uploaded (it may be larger than the server allows).',
    ];

    public function __construct(protected HeroImageService $heroImages, protected SettingsService $settings)
    {
    }

    public function index()
    {
        $owner = $this->heroImages->currentOwner();

        return Inertia::render('Admin/HeroImage/Index', [
            'images' => $this->heroImages->getAll(),
            // Only an agency has this text (null for the superadmin: nothing to edit)
            'offersText' => $owner instanceof Agency ? $this->settings->getOffersText($owner->id) : null,
        ]);
    }

    /** The heading and text of the home page's offers section ("Prices are down, summer is on"). */
    public function updateOffersText(Request $request)
    {
        $owner = $this->heroImages->currentOwner();
        abort_unless($owner instanceof Agency, 403);

        $validated = $request->validate([
            'offers_title' => 'nullable|string|max:255',
            'offers_subtitle' => 'nullable|string|max:500',
        ], [], ['offers_title' => 'heading', 'offers_subtitle' => 'small text']);

        $this->settings->setOffersText($owner->id, $validated['offers_title'] ?? null, $validated['offers_subtitle'] ?? null);

        return back()->with('success', 'Home page text updated.');
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'image_url' => 'required|' . self::IMAGE_RULE,
            'title' => 'nullable|string|max:255',
            'subtitle' => 'nullable|string|max:500',
            'status' => 'nullable|integer|in:0,1',
            'order' => 'nullable|integer|min:0',
        ], self::MESSAGES);

        $this->heroImages->create([
            'image_url' => $request->file('image_url'),
            'title' => $validated['title'] ?? null,
            'subtitle' => $validated['subtitle'] ?? null,
            'status' => $validated['status'] ?? 1,
            'order' => $validated['order'] ?? 0,
            'recorder' => auth()->id(),
        ]);

        return back()->with('success', 'Hero image added.');
    }

    /** Edit: title, subtitle, order, status and (optionally) a new image. */
    public function update(Request $request, int $id)
    {
        $validated = $request->validate([
            'image_url' => 'nullable|' . self::IMAGE_RULE,
            'title' => 'nullable|string|max:255',
            'subtitle' => 'nullable|string|max:500',
            'status' => 'nullable|integer|in:0,1',
            'order' => 'nullable|integer|min:0',
        ], self::MESSAGES);

        $data = collect($validated)->except('image_url')->all();
        if ($request->hasFile('image_url')) {
            $data['image_url'] = $request->file('image_url');
        }
        abort_unless($this->heroImages->update($id, $data), 404);

        return back()->with('success', 'Hero image updated.');
    }

    /** The Status switch on the list. */
    public function toggleStatus(int $id)
    {
        $image = $this->heroImages->getById($id);
        abort_unless($image, 404);
        $this->heroImages->update($id, ['status' => (int) $image->status === 1 ? 0 : 1]);

        return back()->with('success', 'Status updated.');
    }

    public function destroy(int $id)
    {
        abort_unless($this->heroImages->delete($id), 404);

        return back()->with('success', 'Hero image deleted.');
    }
}
