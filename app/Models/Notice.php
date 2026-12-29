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
 * Something someone was told about, shown on Home: new until they leave Home, then under "Earlier".
 * `key` names what it's about (e.g. "part.taken-off:slot:12") so an Undo can take it back and
 * quick runs of the same news can be grouped. Sent only by `App\Support\Notices`.
 *
 * @property-read Person|null $actor Loaded by `withCurrentNames`.
 * @property-read Set|null $aboutSet Loaded by `withCurrentNames`.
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

    /**
     * Who did it, for their face on Home (agreed 2026-12-29): the actor, or for grouped sign-ups
     * the latest to sign up. Notices from before 2026-12-29 have only the name.
     */
    public function actorId(): ?int
    {
        $id = $this->data['actor_id'] ?? null;

        if ($id === null && $this->type === NoticeType::SignedUp) {
            $signUps = $this->data['sign_ups'] ?? [];
            $id = $signUps === [] ? null : (end($signUps)['person_id'] ?? null);
        }

        return $id === null ? null : (int) $id;
    }

    /** The actor's name as the notice has it, for a face without a person to look up. */
    public function actorName(): ?string
    {
        if ($this->type === NoticeType::SignedUp) {
            $signUps = $this->data['sign_ups'] ?? [];

            return $signUps === [] ? null : (end($signUps)['name'] ?? null);
        }

        return $this->data['actor'] ?? null;
    }

    public function text(): string
    {
        return $this->type->text($this->data);
    }

    /**
     * Gives the notices the names their jams and sets have now, so a rename after the notice was
     * sent shows (agreed 2026-12-21). Only in memory; a jam or set that's gone keeps the name it
     * had. Notices are stored with ids (`jam_id`, `set_id`, and `sets[].id` for new sets). Also
     * loads who did each (`actor`) and the set it's about (`aboutSet`), for Home's timeline.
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
        $setModels = $setIds->isEmpty() ? collect() : Set::query()->whereKey($setIds)->get(['id', 'name', 'owner_person_id'])->keyBy('id');
        $sets = $setModels->map(fn (Set $set): string => $set->name);
        $actorIds = $notices->map(fn (Notice $notice): ?int => $notice->actorId())->filter()->unique()->values();
        $actors = $actorIds->isEmpty() ? collect() : Person::query()->whereKey($actorIds)->get()->keyBy('id');

        return $notices->each(function (Notice $notice) use ($jams, $sets, $setModels, $actors): void {
            $data = $notice->data;
            $notice->setRelation('actor', $actors->get($notice->actorId() ?? 0));
            $notice->setRelation('aboutSet', isset($data['set_id']) ? $setModels->get($data['set_id']) : null);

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
