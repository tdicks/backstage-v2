<?php

namespace App\Models;

use App\Enums\NoticeType;
use Database\Factories\NoticeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Something someone was told about, shown under "Since you last looked" on Home until they clear
 * it. `key` names what it's about (e.g. "part.taken-off:slot:12") so an Undo can take it back and
 * quick runs of the same news can be grouped. Sent only by `App\Support\Notices`.
 */
#[Fillable(['person_id', 'type', 'key', 'data'])]
class Notice extends Model
{
    /** @use HasFactory<NoticeFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'type' => NoticeType::class,
            'data' => 'array',
            'read_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /**
     * Not yet cleared.
     *
     * @param  Builder<Notice>  $query
     */
    public function scopeUnread(Builder $query): void
    {
        $query->whereNull('read_at');
    }

    public function text(): string
    {
        return $this->type->text($this->data);
    }
}
