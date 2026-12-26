<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

/**
 * Crops the empty margin (white / near-white / transparent) around an
 * uploaded logo, so the artwork fills the space it is shown in (website
 * header, invoices, sidebar) instead of a big white tile. A faint border or
 * rounded "app icon" frame is treated as margin too. A small padding is kept.
 * Logos with no margin (e.g. a dark background) are left as they are.
 */
class LogoTrimService
{
    /** A pixel counts as artwork when darker than this (0–255) on any channel… */
    private const DARK = 200;

    /** …or clearly coloured (max − min channel). */
    private const COLOURED = 40;

    /** Padding kept around the artwork, as a share of its larger side. */
    private const PADDING = 0.05;

    /**
     * Crops the file in place (same path and format). Returns true when it
     * was cropped. Never throws: a logo that can't be read is left alone.
     */
    public function trim(string $path, string $disk = 'public'): bool
    {
        try {
            $full = Storage::disk($disk)->path($path);
            $info = @getimagesize($full);
            if (! $info || ! function_exists('imagecreatefromstring')) {
                return false;
            }
            [$w, $h] = $info;
            $mime = $info['mime'];
            if (! in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true) || $w * $h > 25_000_000) {
                return false;
            }

            $img = @imagecreatefromstring((string) file_get_contents($full));
            if (! $img) {
                return false;
            }

            $box = $this->contentBox($img, $w, $h);
            if (! $box) {
                imagedestroy($img);

                return false;
            }
            [$x1, $y1, $x2, $y2] = $box;

            $pad = (int) round(max($x2 - $x1, $y2 - $y1) * self::PADDING);
            $x1 = max(0, $x1 - $pad);
            $y1 = max(0, $y1 - $pad);
            $x2 = min($w - 1, $x2 + $pad);
            $y2 = min($h - 1, $y2 + $pad);
            $cw = $x2 - $x1 + 1;
            $ch = $y2 - $y1 + 1;

            // Nothing worth cropping (less than 4% off each way)
            if ($cw > $w * 0.96 && $ch > $h * 0.96) {
                imagedestroy($img);

                return false;
            }

            $out = imagecreatetruecolor($cw, $ch);
            if ($mime === 'image/jpeg') {
                imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
            } else {
                imagealphablending($out, false);
                imagesavealpha($out, true);
                imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
            }
            imagecopy($out, $img, 0, 0, $x1, $y1, $cw, $ch);

            $saved = match ($mime) {
                'image/png' => imagepng($out, $full, 6),
                'image/webp' => imagewebp($out, $full, 92),
                default => imagejpeg($out, $full, 92),
            };
            imagedestroy($img);
            imagedestroy($out);

            return (bool) $saved;
        } catch (\Throwable $e) {
            Log::warning('Logo trim skipped: ' . $e->getMessage(), ['path' => $path]);

            return false;
        }
    }

    /** The artwork's bounding box [x1, y1, x2, y2], or null when the whole image is artwork / empty. */
    private function contentBox(\GdImage $img, int $w, int $h): ?array
    {
        // Large logos: look at every 2nd pixel (plenty for a margin)
        $step = $w * $h > 1_000_000 ? 2 : 1;
        $x1 = $w;
        $y1 = $h;
        $x2 = -1;
        $y2 = -1;

        for ($y = 0; $y < $h; $y += $step) {
            for ($x = 0; $x < $w; $x += $step) {
                $c = imagecolorat($img, $x, $y);
                $a = ($c >> 24) & 0x7F; // 127 = fully transparent
                if ($a > 100) {
                    continue;
                }
                $r = ($c >> 16) & 0xFF;
                $g = ($c >> 8) & 0xFF;
                $b = $c & 0xFF;
                $min = min($r, $g, $b);
                if ($min < self::DARK || max($r, $g, $b) - $min > self::COLOURED) {
                    if ($x < $x1) $x1 = $x;
                    if ($x > $x2) $x2 = $x;
                    if ($y < $y1) $y1 = $y;
                    if ($y > $y2) $y2 = $y;
                }
            }
        }

        if ($x2 < 0) {
            return null; // blank
        }

        return [$x1, $y1, min($w - 1, $x2 + $step - 1), min($h - 1, $y2 + $step - 1)];
    }
}
