<?php

namespace App\Services\TravelQuote;

use App\Models\Agency;
use App\Models\Booking;
use App\Models\TravelQuote;
use Illuminate\Support\Facades\Auth;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class TravelQuoteService
{
    /**
     * Get all travel quotes with feedback
     */
    public function getAllQuotes()
    {
        // Only the signed-in agency's own quotes
        return TravelQuote::ownedByCurrentAgency()->with('feedback')
            // The service of the booking it was made from (flight, visa…), for the edit form's date
            ->addSelect(['booking_type' => Booking::select('type')->whereColumn('bookings.id', 'travel_quotes.booking_id')->limit(1)])
            ->orderBy('created_at', 'desc')->get();
    }

    /**
     * Create a new travel quote (it belongs to the signed-in agency)
     */
    public function createQuote(array $data)
    {
        $agencyId = Auth::guard('agency')->user()?->agency_id;
        abort_unless($agencyId, 403, 'Only an agency can create travel quotes.');

        return TravelQuote::create($data + ['owner_type' => Agency::class, 'owner_id' => $agencyId]);
    }

    /**
     * Get a single travel quote by UID (the signed-in agency's own only)
     */
    public function getQuoteByUid(string $uid)
    {
        return TravelQuote::ownedByCurrentAgency()->where('uid', $uid)->with('feedback')->firstOrFail();
    }

    /** Stops an agency reaching another agency's quote (404, as if it didn't exist) */
    public function authorizeOwner(TravelQuote $travelQuote): void
    {
        abort_unless(TravelQuote::ownedByCurrentAgency()->whereKey($travelQuote->id)->exists(), 404);
    }

    /**
     * Get public quote preview by UID (for sharing with customers)
     */
    public function getPublicQuotePreview(string $uid)
    {
        return TravelQuote::where('uid', $uid)->with('feedback')->firstOrFail();
    }

    /**
     * Update a travel quote
     */
    public function updateQuote(TravelQuote $travelQuote, array $data)
    {
        $travelQuote->update($data);
        return $travelQuote;
    }

    /**
     * Delete a travel quote
     */
    public function deleteQuote(TravelQuote $travelQuote)
    {
        return $travelQuote->delete();
    }

    /**
     * Upload single image and return path
     */
    public function uploadImage(UploadedFile $file)
    {
        $timestamp = now()->timestamp;
        $random = random_int(1000, 9999);
        $extension = $file->getClientOriginalExtension();

        $filename = "travel_quote_{$timestamp}_{$random}.{$extension}";
        $path = $file->storeAs('travel-quotes', $filename, 'public');

        return '/storage/' . $path;
    }

    /**
     * Upload multiple images for a travel quote
     */
    public function uploadImages(array $files)
    {
        $imagePaths = [];

        foreach ($files as $file) {
            if ($file instanceof UploadedFile) {
                $imagePaths[] = $this->uploadImage($file);
            }
        }

        return $imagePaths;
    }

    /**
     * Delete image from storage
     */
    public function deleteImage(string $imagePath)
    {
        $path = str_replace('/storage/', '', $imagePath);
        if (Storage::disk('public')->exists($path)) {
            Storage::disk('public')->delete($path);
        }
    }

    /**
     * Delete all images when quote is deleted
     */
    public function deleteAllImages(array $imagePaths)
    {
        foreach ($imagePaths as $imagePath) {
            $this->deleteImage($imagePath);
        }
    }
}
