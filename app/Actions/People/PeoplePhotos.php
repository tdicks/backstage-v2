<?php

namespace App\Actions\People;

use App\Models\Person;
use GdImage;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * People's photos (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * cut to a 512px square from the middle, turned the right way up, and saved as WebP, which drops
 * where and how it was taken. Each person's photos live in their own folder on the photos disk (the
 * bucket on Laravel Cloud). Removing one keeps the file until the next upload, so Undo can put it back.
 */
class PeoplePhotos
{
    public const int SIZE = 512;

    public function disk(): Filesystem
    {
        return Storage::disk(config('filesystems.photos_disk'));
    }

    public function save(Person $person, UploadedFile $upload): void
    {
        $webp = $this->squared($upload->getRealPath());
        $path = $this->folder($person).'/'.Str::random(20).'.webp';

        $this->disk()->put($path, $webp);

        foreach ($this->disk()->files($this->folder($person)) as $old) {
            if ($old !== $path) {
                $this->disk()->delete($old);
            }
        }

        $person->forceFill(['photo_path' => $path])->save();
    }

    public function remove(Person $person): void
    {
        $person->forceFill(['photo_path' => null])->save();
    }

    /** Undo for remove: the photo that's still in their folder, if there is one. */
    public function putBack(Person $person): void
    {
        $kept = collect($this->disk()->files($this->folder($person)))->last();

        if ($person->photo_path === null && $kept !== null) {
            $person->forceFill(['photo_path' => $kept])->save();
        }
    }

    /** Leaving Backstage: the photo goes for good. */
    public function forget(Person $person): void
    {
        $this->disk()->deleteDirectory($this->folder($person));
        $person->forceFill(['photo_path' => null])->save();
    }

    private function folder(Person $person): string
    {
        return "photos/{$person->id}";
    }

    private function squared(string $file): string
    {
        $source = @imagecreatefromstring((string) file_get_contents($file));

        if ($source === false) {
            throw new RuntimeException('That file is not a picture we can read.');
        }

        $source = $this->upright($source, $file);
        $side = min(imagesx($source), imagesy($source));
        $square = imagecreatetruecolor(self::SIZE, self::SIZE);
        imagecopyresampled(
            $square,
            $source,
            0,
            0,
            intdiv(imagesx($source) - $side, 2),
            intdiv(imagesy($source) - $side, 2),
            self::SIZE,
            self::SIZE,
            $side,
            $side,
        );

        ob_start();
        imagewebp($square, null, 80);

        return (string) ob_get_clean();
    }

    /** Phones store photos sideways with a note saying which way is up. */
    private function upright(GdImage $image, string $file): GdImage
    {
        $orientation = function_exists('exif_read_data') ? (@exif_read_data($file)['Orientation'] ?? 1) : 1;

        return match ((int) $orientation) {
            3 => imagerotate($image, 180, 0) ?: $image,
            6 => imagerotate($image, -90, 0) ?: $image,
            8 => imagerotate($image, 90, 0) ?: $image,
            default => $image,
        };
    }
}
