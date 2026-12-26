<?php

namespace App\Actions\Displays;

use App\Models\Display;
use App\Models\User;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * The one logo every display shows when no jam is on (agreed 2026-12-26), kept on the photos disk
 * as it was uploaded. Its address changes with each new logo, so screens can keep it for a long time.
 */
class DisplayLogo
{
    public const string FOLDER = 'branding';

    /** @var array<string, string> */
    public const array TYPES = [
        'png' => 'image/png',
        'webp' => 'image/webp',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'svg' => 'image/svg+xml',
    ];

    public function disk(): Filesystem
    {
        return Storage::disk(config('filesystems.photos_disk'));
    }

    /** The logo's path on the disk, or null when there isn't one. */
    public function path(): ?string
    {
        return collect($this->disk()->files(self::FOLDER))->first();
    }

    /** Where screens load it from, or null when there's no logo. */
    public function url(): ?string
    {
        $path = $this->path();

        return $path === null ? null : route('api.v1.display-logo', ['v' => pathinfo($path, PATHINFO_FILENAME)]);
    }

    public function contentType(string $path): string
    {
        return self::TYPES[strtolower(pathinfo($path, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
    }

    /** Saves a new logo from a file on this machine, replacing the old one. */
    public function save(User $user, string $file, string $extension): void
    {
        Gate::forUser($user)->authorize('create', Display::class);

        $extension = strtolower($extension);
        abort_unless(array_key_exists($extension, self::TYPES), 422, 'The logo needs to be a PNG, WebP, JPEG or SVG.');

        $path = self::FOLDER.'/'.Str::random(20).'.'.$extension;
        $this->disk()->put($path, (string) file_get_contents($file));

        foreach ($this->disk()->files(self::FOLDER) as $old) {
            if ($old !== $path) {
                $this->disk()->delete($old);
            }
        }
    }

    public function remove(User $user): void
    {
        Gate::forUser($user)->authorize('create', Display::class);

        $this->disk()->deleteDirectory(self::FOLDER);
    }
}
