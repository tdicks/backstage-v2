<?php

namespace App\Models;

use App\Enums\NoticeType;
use Database\Factories\NoticeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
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
    /**
     * The set whose own page a notice opens: any notice about one set (agreed 2026-12-23: the set's page,
     * not its jam), unless the set was deleted, which opens its jam instead.
     */
    public function linkedSetId(): ?int
    {
        return isset($this->data['set_id']) && $this->type !== NoticeType::SetRubbedOut ? (int) $this->data['set_id'] : null;
    }

    /** Where tapping the notice goes: the set's page, the jam's sheet, the song in the songbook, or Home. */
    public function url(): string
    {
        $setId = $this->linkedSetId();

        return match (true) {
            $setId !== null => '/sets/'.$setId,
            isset($this->data['jam_id']) => '/jams/'.$this->data['jam_id'],
            isset($this->data['song_id']) => '/songbook/'.$this->data['song_id'],
            default => '/',
        };
    }

    public function scopeUnread(Builder $query): void
    {
        $query->whereNull('read_at');
    }

    public function text(): string
    {
        return $this->type->text($this->data);
    }

    /**
     * Gives the notices the names their jams and sets have now, so a rename after the notice was
     * sent shows (agreed 2026-12-21). Only in memory; a jam or set that's gone keeps the name it
     * had. Notices are stored with ids (`jam_id`, `set_id`, and `sets[].id` for new sets).
     *
     * @param  Collection<int, Notice>  $notices
     * @return Collection<int, Notice>
     */
    public static function withCurrentNames(Collection $notices): Collection
    {
        $jamIds = $notices->pluck('data.jam_id')->filter()->unique()->values();
        $setIds = $notices->pluck('data.set_id')
            ->merge($notices->flatMap(fn (Notice $notice): array => array_column($notice->data['sets'] ?? [], 'id')))
            ->filter()->unique()->values();
        $jams = $jamIds->isEmpty() ? collect() : Jam::query()->whereKey($jamIds)->pluck('name', 'id');
        $sets = $setIds->isEmpty() ? collect() : Set::query()->whereKey($setIds)->pluck('name', 'id');

        return $notices->each(function (Notice $notice) use ($jams, $sets): void {
            $data = $notice->data;

            if (isset($data['jam_id'], $jams[$data['jam_id']])) {
                $data['jam'] = $jams[$data['jam_id']];
            }

            if (isset($data['set_id'], $sets[$data['set_id']])) {
                $data['set'] = $sets[$data['set_id']];
            }

            if (isset($data['sets']) && is_array($data['sets'])) {
                $data['sets'] = array_map(fn (array $listed): array => [...$listed, 'name' => $sets[$listed['id']] ?? $listed['name']], $data['sets']);
            }

            $notice->data = $data;
        });
    }
}
