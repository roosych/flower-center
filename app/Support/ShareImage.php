<?php

namespace App\Support;

use GdImage;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * The picture a link shows when shared (WhatsApp, Telegram, Facebook, Instagram): 1200×630 JPEG, the size and
 * format every network takes (WebP is not shown by WhatsApp, LinkedIn and others; a tall photo is cropped by
 * Facebook to 1.91:1). The whole photo stands in the middle — nothing of the bouquet is cut — over the same
 * photo blurred and lightened, so the sides are not empty bars.
 *
 * Made once, on first ask, next to the photo's own files (`forget()` deletes it with the photo: the media library
 * removes only files it knows); a new or another first photo is another file. `VERSION` goes up when the look
 * changes.
 */
class ShareImage
{
    public const WIDTH = 1200;

    public const HEIGHT = 630;

    private const VERSION = 4;

    /** The address of the share picture made from `$media` (from its `$conversion`, which is already upright). */
    public static function url(?Media $media, ?string $conversion = null): ?string
    {
        if ($media === null) {
            return null;
        }
        $disk = Storage::disk($media->disk);
        $path = self::directory($media).'/'.$media->id.'-v'.self::VERSION.'.jpg';

        if (! $disk->exists($path)) {
            $source = $conversion && $media->hasGeneratedConversion($conversion) ? $media->getPathRelativeToRoot($conversion) : $media->getPathRelativeToRoot();
            $jpeg = self::render((string) $disk->get($source));
            if ($jpeg === null) {
                return null;
            }
            $disk->put($path, $jpeg, 'public');
            // Earlier versions of this picture go.
            $disk->delete(array_values(array_diff($disk->files(dirname($path)), [$path])));
        }

        return $disk->url($path);
    }

    /** A photo is deleted: its share pictures go with it (`AppServiceProvider`, on the media's `deleting`). */
    public static function forget(Media $media): void
    {
        Storage::disk($media->disk)->deleteDirectory(self::directory($media));
    }

    private static function directory(Media $media): string
    {
        return dirname($media->getPathRelativeToRoot()).'/share';
    }

    /** The JPEG, or null when the file is not a picture GD can read. */
    public static function render(string $bytes): ?string
    {
        $photo = @imagecreatefromstring($bytes);
        if (! $photo instanceof GdImage) {
            Log::warning('ShareImage: not a picture');

            return null;
        }
        $w = imagesx($photo);
        $h = imagesy($photo);
        // A cut-out on a transparent background (a PNG) goes onto white: transparency is grey in a JPEG.
        $flat = imagecreatetruecolor($w, $h);
        imagefill($flat, 0, 0, imagecolorallocate($flat, 255, 255, 255));
        imagealphablending($flat, true);
        imagecopy($flat, $photo, 0, 0, 0, 0, $w, $h);
        $photo = $flat;
        $canvas = imagecreatetruecolor(self::WIDTH, self::HEIGHT);

        // The backdrop: the middle of the photo filling the frame, blurred hard on a small copy and blown up in
        // steps (smooth, no blocks), then lightened.
        $scale = max(self::WIDTH / $w, self::HEIGHT / $h);
        $cropW = self::WIDTH / $scale;
        $cropH = self::HEIGHT / $scale;
        $small = imagecreatetruecolor(120, 63);
        imagecopyresampled($small, $photo, 0, 0, (int) (($w - $cropW) / 2), (int) (($h - $cropH) / 2), 120, 63, (int) $cropW, (int) $cropH);
        for ($i = 0; $i < 30; $i++) {
            imagefilter($small, IMG_FILTER_GAUSSIAN_BLUR);
        }
        $backdrop = $small;
        foreach ([300, 600, self::WIDTH] as $width) {
            $backdrop = imagescale($backdrop, $width, (int) round($width * self::HEIGHT / self::WIDTH), IMG_BICUBIC);
            for ($i = 0; $i < 3; $i++) {
                imagefilter($backdrop, IMG_FILTER_GAUSSIAN_BLUR);
            }
        }
        imagecopy($canvas, $backdrop, 0, 0, 0, 0, self::WIDTH, self::HEIGHT);
        imagealphablending($canvas, true);
        imagefilledrectangle($canvas, 0, 0, self::WIDTH, self::HEIGHT, imagecolorallocatealpha($canvas, 255, 255, 255, 60));

        // The photo itself, whole, as large as fits.
        $fit = min(self::WIDTH / $w, self::HEIGHT / $h);
        $fw = (int) round($w * $fit);
        $fh = (int) round($h * $fit);
        imagecopyresampled($canvas, $photo, (int) ((self::WIDTH - $fw) / 2), (int) ((self::HEIGHT - $fh) / 2), 0, 0, $fw, $fh, $w, $h);

        imageinterlace($canvas, true);
        ob_start();
        imagejpeg($canvas, null, 86);

        return (string) ob_get_clean();
    }
}
