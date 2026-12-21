<?php

namespace App\Support;

/**
 * Which build of the front end is live: a short fingerprint of Vite's manifest, which changes with
 * every deploy that changes the app's files. The page shell carries the build it was served with and
 * every response says which is live, so an app left open (or on a phone's Home Screen) knows to
 * reload. "dev" while Vite's dev server is running or nothing has been built.
 */
class AppBuild
{
    public const string HEADER = 'X-App-Build';

    private static ?string $id = null;

    public static function id(): string
    {
        if (self::$id !== null) {
            return self::$id;
        }

        $manifest = public_path('build/manifest.json');

        return self::$id = is_file(public_path('hot')) || ! is_file($manifest) ? 'dev' : substr((string) md5_file($manifest), 0, 12);
    }

    /** For tests: pretend a build is live, or work it out again on next use (`null`). */
    public static function set(?string $id): void
    {
        self::$id = $id;
    }
}
