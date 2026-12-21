<?php

namespace App\Import;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PDO;
use Throwable;

/**
 * A v1 database uploaded in the back office (see .ai/rules/domain/data-import.md). The upload is
 * kept privately on the default disk only until it's imported or discarded; anything older than
 * an hour is deleted. Each run copies it to a local temp file (unzipping a .gz backup), points the
 * read-only `legacy` connection at the copy, runs the importer and puts the connection back.
 */
class LegacyUpload
{
    public const string DIRECTORY = 'v1-imports';

    /** How long an upload may wait before it's deleted. */
    public const int KEEP_MINUTES = 60;

    /** The most a .gz backup may unzip to, so a bad file can't fill the disk. */
    private const int MAX_BYTES = 512 * 1024 * 1024;

    public static function diskName(): string
    {
        return (string) config('filesystems.default');
    }

    /** The upload waiting to be imported (the newest), as a path on the disk. */
    public function pending(): ?string
    {
        $this->deleteStale();

        return collect($this->disk()->files(self::DIRECTORY))
            ->sortByDesc(fn (string $path): int => $this->disk()->lastModified($path))
            ->first();
    }

    /** When an upload arrived. */
    public function uploadedAt(string $path): Carbon
    {
        return Carbon::createFromTimestamp($this->disk()->lastModified($path));
    }

    /** Deletes every upload but this one, so a newer copy replaces an older one. */
    public function keepOnly(string $path): void
    {
        $this->disk()->delete(array_values(array_diff($this->disk()->files(self::DIRECTORY), [$path])));
    }

    /** Deletes every upload. */
    public function discard(): void
    {
        $this->disk()->delete($this->disk()->files(self::DIRECTORY));
    }

    /** Deletes uploads left for longer than KEEP_MINUTES. */
    public function deleteStale(): void
    {
        $cutoff = now()->subMinutes(self::KEEP_MINUTES)->getTimestamp();

        $this->disk()->delete(
            collect($this->disk()->files(self::DIRECTORY))
                ->filter(fn (string $path): bool => $this->disk()->lastModified($path) < $cutoff)
                ->values()
                ->all(),
        );
    }

    /**
     * Runs the importer against an upload. A dry run writes nothing to v2.
     *
     * @throws NotAV1Database
     */
    public function run(string $path, bool $isDryRun): ImportReport
    {
        $local = $this->localCopy($path);
        $original = config('database.connections.legacy');

        try {
            $this->assertV1($local);

            config(['database.connections.legacy' => [
                'driver' => 'sqlite',
                'database' => $local,
                'prefix' => '',
                'foreign_key_constraints' => false,
            ]]);
            DB::purge('legacy');

            return app(LegacyImporter::class)->run($isDryRun);
        } finally {
            DB::purge('legacy');
            config(['database.connections.legacy' => $original]);
            @unlink($local);
        }
    }

    private function disk(): Filesystem
    {
        return Storage::disk(self::diskName());
    }

    /** Copies the upload to a local temp file, unzipping it if it's a .gz backup. */
    private function localCopy(string $path): string
    {
        if (! str_starts_with($path, self::DIRECTORY.'/') || ! $this->disk()->exists($path)) {
            throw new NotAV1Database('That upload has gone. Upload the v1 database again.');
        }

        $local = (string) tempnam(sys_get_temp_dir(), 'v1-');
        $in = $this->disk()->readStream($path);
        $out = fopen($local, 'wb');

        if ($in === null || $out === false) {
            @unlink($local);

            throw new NotAV1Database("Couldn't read the upload. Try uploading the file again.");
        }

        stream_copy_to_stream($in, $out);
        fclose($in);
        fclose($out);

        return $this->startsWith($local, "\x1f\x8b") ? $this->unzip($local) : $local;
    }

    private function unzip(string $zipped): string
    {
        $local = (string) tempnam(sys_get_temp_dir(), 'v1-');

        try {
            $in = gzopen($zipped, 'rb');
            $out = fopen($local, 'wb');

            if ($in === false || $out === false) {
                throw new NotAV1Database("Couldn't unzip the upload.");
            }

            $written = 0;

            while (! gzeof($in)) {
                $chunk = (string) gzread($in, 1024 * 1024);
                $written += strlen($chunk);

                if ($written > self::MAX_BYTES) {
                    throw new NotAV1Database('That backup unzips to more than 512 MB, far bigger than v1 ever was.');
                }

                fwrite($out, $chunk);
            }

            gzclose($in);
            fclose($out);
        } catch (Throwable $exception) {
            @unlink($local);

            throw $exception;
        } finally {
            @unlink($zipped);
        }

        return $local;
    }

    /** @throws NotAV1Database */
    private function assertV1(string $local): void
    {
        if (! $this->startsWith($local, "SQLite format 3\0")) {
            throw new NotAV1Database("That isn't an SQLite database. Upload v1's database file (or its .gz backup).");
        }

        $pdo = new PDO('sqlite:'.$local, null, null, [PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY]);
        $tables = $pdo->query("select name from sqlite_master where type = 'table'")?->fetchAll(PDO::FETCH_COLUMN) ?: [];
        $missing = array_values(array_diff(LegacyImporter::TABLES, $tables));
        $pdo = null;

        if ($missing !== []) {
            throw new NotAV1Database("That database isn't v1's: it has no ".implode(', ', $missing).' table'.(count($missing) === 1 ? '' : 's').'.');
        }
    }

    private function startsWith(string $file, string $bytes): bool
    {
        $handle = fopen($file, 'rb');

        if ($handle === false) {
            return false;
        }

        $start = (string) fread($handle, strlen($bytes));
        fclose($handle);

        return $start === $bytes;
    }
}
