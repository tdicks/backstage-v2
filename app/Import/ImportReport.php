<?php

namespace App\Import;

/**
 * What an import run did: per v1 table, how many rows were imported, already imported or
 * skipped (and why), plus the songbook review list of near matches.
 */
class ImportReport
{
    /** @var array<string, array{read: int, imported: int, already: int, skipped: int}> */
    private array $tables = [];

    /** @var list<array{table: string, id: int|string, reason: string}> */
    private array $skipped = [];

    /** @var list<array{legacy_table: string, legacy_id: int|string, title: string, artist: string, song_id: int, near_song_id: int, near_title: string, near_artist: string}> */
    private array $review = [];

    /** Hand-written names that matched exactly one member and went to them. */
    private int $linkedToMember = 0;

    public function __construct(public readonly bool $isDryRun) {}

    public function linkedToMember(): void
    {
        $this->linkedToMember++;
    }

    public function linkedToMemberCount(): int
    {
        return $this->linkedToMember;
    }

    /** Lists a table in the report even if it turns out to have no rows. */
    public function expect(string $table): void
    {
        $this->table($table);
    }

    public function read(string $table): void
    {
        $this->table($table);
        $this->tables[$table]['read']++;
    }

    public function imported(string $table): void
    {
        $this->table($table);
        $this->tables[$table]['imported']++;
    }

    public function already(string $table): void
    {
        $this->table($table);
        $this->tables[$table]['already']++;
    }

    public function skip(string $table, int|string $id, string $reason): void
    {
        $this->table($table);
        $this->tables[$table]['skipped']++;
        $this->skipped[] = ['table' => $table, 'id' => $id, 'reason' => $reason];
    }

    /** A new song that looks like one already in the songbook. Kept separate until someone decides. */
    public function nearMatch(string $legacyTable, int|string $legacyId, string $title, string $artist, int $songId, int $nearSongId, string $nearTitle, string $nearArtist): void
    {
        $this->review[] = [
            'legacy_table' => $legacyTable,
            'legacy_id' => $legacyId,
            'title' => $title,
            'artist' => $artist,
            'song_id' => $songId,
            'near_song_id' => $nearSongId,
            'near_title' => $nearTitle,
            'near_artist' => $nearArtist,
        ];
    }

    /** @return array<string, array{read: int, imported: int, already: int, skipped: int}> */
    public function tables(): array
    {
        return $this->tables;
    }

    /** @return list<array{table: string, id: int|string, reason: string}> */
    public function skipped(): array
    {
        return $this->skipped;
    }

    /** @return list<array{legacy_table: string, legacy_id: int|string, title: string, artist: string, song_id: int, near_song_id: int, near_title: string, near_artist: string}> */
    public function review(): array
    {
        return $this->review;
    }

    /** @return array{read: int, imported: int, already: int, skipped: int} */
    public function for(string $table): array
    {
        return $this->tables[$table] ?? ['read' => 0, 'imported' => 0, 'already' => 0, 'skipped' => 0];
    }

    private function table(string $table): void
    {
        $this->tables[$table] ??= ['read' => 0, 'imported' => 0, 'already' => 0, 'skipped' => 0];
    }
}
