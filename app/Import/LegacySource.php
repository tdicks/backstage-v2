<?php

namespace App\Import;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;
use stdClass;

/**
 * Reads v1's database through the `legacy` connection. Read-only by construction: it only offers
 * reads, and it switches the database session to read-only before the first one.
 */
class LegacySource
{
    private bool $isReadOnly = false;

    /**
     * Every row of a v1 table in id order, fetched in chunks.
     *
     * @return LazyCollection<int, stdClass>
     */
    public function rows(string $table): LazyCollection
    {
        return $this->connection()->table($table)->lazyById(500);
    }

    public function count(string $table): int
    {
        return $this->connection()->table($table)->count();
    }

    private function connection(): Connection
    {
        $connection = DB::connection('legacy');

        if (! $this->isReadOnly) {
            match ($connection->getDriverName()) {
                'sqlite' => $connection->statement('PRAGMA query_only = ON'),
                'pgsql' => $connection->statement('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY'),
                default => $connection->statement('SET SESSION TRANSACTION READ ONLY'),
            };
            $this->isReadOnly = true;
        }

        return $connection;
    }
}
