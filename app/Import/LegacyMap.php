<?php

namespace App\Import;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * The `legacy_imports` table: which v2 record each v1 row became. Makes the import re-runnable.
 * The whole table is read once per run and new rows are written in batches, so a run costs a
 * handful of queries here rather than two per v1 row (which mattered on a networked database).
 */
class LegacyMap
{
    private const int BATCH_SIZE = 500;

    /** @var array<string, int>|null "table:id" => v2 id, once loaded */
    private ?array $ids = null;

    /** @var list<array{legacy_table: string, legacy_id: int|string, model_type: string, model_id: int, created_at: mixed, updated_at: mixed}> */
    private array $unsaved = [];

    /** The v2 id a v1 row became, or null if it hasn't been imported. */
    public function find(string $legacyTable, int|string|null $legacyId): ?int
    {
        if ($legacyId === null) {
            return null;
        }

        return $this->ids()[$legacyTable.':'.$legacyId] ?? null;
    }

    public function remember(string $legacyTable, int|string $legacyId, Model $model): void
    {
        $this->ids();
        $this->ids[$legacyTable.':'.$legacyId] = (int) $model->getKey();
        $this->unsaved[] = [
            'legacy_table' => $legacyTable,
            'legacy_id' => $legacyId,
            'model_type' => $model->getMorphClass(),
            'model_id' => (int) $model->getKey(),
            'created_at' => now(),
            'updated_at' => now(),
        ];

        if (count($this->unsaved) >= self::BATCH_SIZE) {
            $this->save();
        }
    }

    /** Writes the rows remembered since the last save. */
    public function save(): void
    {
        foreach (array_chunk($this->unsaved, self::BATCH_SIZE) as $batch) {
            DB::table('legacy_imports')->insert($batch);
        }

        $this->unsaved = [];
    }

    /** Forgets everything loaded or waiting to be saved, e.g. after a dry run is rolled back. */
    public function flush(): void
    {
        $this->ids = null;
        $this->unsaved = [];
    }

    /** @return array<string, int> */
    private function ids(): array
    {
        if ($this->ids === null) {
            $this->ids = [];

            foreach (DB::table('legacy_imports')->select(['legacy_table', 'legacy_id', 'model_id'])->cursor() as $row) {
                $this->ids[$row->legacy_table.':'.$row->legacy_id] = (int) $row->model_id;
            }
        }

        return $this->ids;
    }
}
