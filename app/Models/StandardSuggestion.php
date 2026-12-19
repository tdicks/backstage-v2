<?php

namespace App\Models;

use Database\Factories\StandardSuggestionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone suggesting a song as a standard, or Backstage doing so (no person) once the song has been
 * played at enough jams (`jam_count` is how many, at the time). Open until an admin answers:
 * `accepted` (marked as a standard) or `not_now`.
 */
#[Fillable(['person_id', 'jam_count', 'outcome', 'answered_at'])]
class StandardSuggestion extends Model
{
    /** @use HasFactory<StandardSuggestionFactory> */
    use HasFactory;

    public const string Accepted = 'accepted';

    public const string NotNow = 'not_now';

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'person_id' => null,
        'jam_count' => null,
        'outcome' => null,
        'answered_at' => null,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'jam_count' => 'integer',
            'answered_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Song, $this> */
    public function song(): BelongsTo
    {
        return $this->belongsTo(Song::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    public function isBackstages(): bool
    {
        return $this->person_id === null;
    }

    /** @param  Builder<StandardSuggestion>  $query */
    #[Scope]
    protected function open(Builder $query): void
    {
        $query->whereNull('answered_at');
    }
}
