<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Model;

/**
 * Optimistic concurrency for models people edit together. Every saved change bumps `version`;
 * writes compare the version the client last saw (see api/concurrency-realtime-offline.md).
 *
 * @mixin Model
 */
trait HasVersion
{
    public static function bootHasVersion(): void
    {
        static::updating(function (Model $model): void {
            if (! $model->isDirty('version')) {
                $model->setAttribute('version', (int) $model->getOriginal('version') + 1);
            }
        });
    }

    public function initializeHasVersion(): void
    {
        $this->mergeCasts(['version' => 'integer']);
        $this->attributes['version'] ??= 1;
    }

    /** Whether the client's copy is the latest. */
    public function isVersion(int $version): bool
    {
        return (int) $this->version === $version;
    }
}
