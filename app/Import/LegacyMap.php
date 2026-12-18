<?php

namespace App\Import;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * The `legacy_imports` table: which v2 record each v1 row became. Makes the import re-runnable.
 */
class LegacyMap
{
    /** @var array<string, int|null> */
    private array $cache = [];

    /** The v2 id a v1 row became, or null if it hasn't been imported. */
    public function find(string $legacyTable, int|string|null $legacyId): ?int
    {
        if ($legacyId === null) {
            return null;
        }

        $key = $legacyTable.':'.$legacyId;

        if (! array_key_exists($key, $this->cache)) {
            $modelId = DB::table('legacy_imports')
                ->where('legacy_table', $legacyTable)
                ->where('legacy_id', $legacyId)
                ->value('model_id');
            $this->cache[$key] = $modelId === null ? null : (int) $modelId;
        }

        return $this->cache[$key];
    }

    public function remember(string $legacyTable, int|string $legacyId, Model $model): void
    {
        DB::table('legacy_imports')->insert([
            'legacy_table' => $legacyTable,
            'legacy_id' => $legacyId,
            'model_type' => $model->getMorphClass(),
            'model_id' => $model->getKey(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->cache[$legacyTable.':'.$legacyId] = (int) $model->getKey();
    }

    /** Forgets cached lookups, e.g. after a dry run is rolled back. */
    public function flush(): void
    {
        $this->cache = [];
    }
}
