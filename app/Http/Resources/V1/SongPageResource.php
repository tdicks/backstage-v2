<?php

namespace App\Http\Resources\V1;

use App\Actions\Sets\AddSong;
use App\Enums\JamStatus;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Support\Songbook\PartCoverage;
use Illuminate\Contracts\Auth\Access\Gate as GateContract;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;

/**
 * A song's page in the songbook: links out, its usual parts, what you can play on it, who else can,
 * the sets it's coming up on and was played in, its standard suggestion, and the sets you could add it to.
 *
 * @mixin Song
 */
class SongPageResource extends JsonResource
{
    /**
     * @return array{id: int, title: string, artist: string, duration_seconds: int|null, is_standard: bool, added_by: PersonResource|null, lyrics_url: string, tab_url: string, play_url: string, usual_parts: list<array{id: int, name: string}>, your_parts: list<int>, offered_parts: list<array{id: int, name: string}>, players: list<array{part: array{id: int, name: string}, people: list<PersonResource>}>, played: array{count: int, since: string|null, sets: list<array{set_id: int, set: string, jam_id: int|null, jam: string|null, played_at: string}>}, coming_up: list<array{set_id: int, set: string, jam_id: int|null, jam: string|null, starts_on: string|null}>, suggestion: array{by: list<string>, by_backstage: bool, reason: string|null}|null, you_suggested: bool, your_sets: list<array{id: int, name: string, jam_id: int|null, jam: string|null, starts_on: string|null, is_on_it: bool, also_on: string|null}>, new_set_jam: array{id: int, name: string, starts_on: string}|null, tonight: array{counting: 'here'|'going', person_ids: list<int>, day_word: 'tonight'|'today'}|null, abilities: array{edit: bool, mark_standard: bool, suggest_standard: bool}}
     */
    public function toArray(Request $request): array
    {
        $viewer = $request->user()->person;
        $gate = Gate::forUser($request->user());
        $usualParts = $this->usualParts->where('is_active', true)->values();
        $capabilities = $this->capabilities()
            ->with(['part', 'person'])
            ->whereHas('person', fn (Builder $person) => $person->whereNull('anonymised_at')->whereNull('merged_into_person_id'))
            ->get();
        $yours = $capabilities->where('person_id', $viewer?->id);
        $open = $this->standardSuggestions()->open()->with('person')->get();

        return [
            'id' => $this->id,
            'title' => $this->title,
            'artist' => $this->artist,
            'duration_seconds' => $this->duration_seconds,
            'is_standard' => $this->is_standard,
            'added_by' => $this->addedBy === null ? null : new PersonResource($this->addedBy),
            'lyrics_url' => $this->lyricsUrl(),
            'play_url' => $this->playUrl(),
            'tab_url' => $this->tabUrl(),
            'usual_parts' => $usualParts->map(fn (Part $part): array => self::part($part))->all(),
            'your_parts' => $yours->pluck('part_id')->map(fn (mixed $id): int => (int) $id)->values()->all(),
            'offered_parts' => $this->offeredParts($yours),
            'players' => $this->players($capabilities, $usualParts, $viewer?->id),
            'played' => $this->played(),
            'coming_up' => $this->comingUp($gate),
            'suggestion' => $request->user()->is_admin ? SongbookSongResource::suggestion($open) : null,
            'you_suggested' => $open->contains('person_id', $viewer?->id),
            'your_sets' => $this->yourSets($viewer),
            'new_set_jam' => $this->newSetJam($request),
            'tonight' => $this->tonight(),
            'abilities' => [
                'edit' => $gate->allows('edit', $this->resource),
                'mark_standard' => $gate->allows('markStandard', $this->resource),
                'suggest_standard' => $gate->allows('suggestStandard', $this->resource),
            ],
        ];
    }

    /**
     * Who's at tonight's jam, to mark them under "Who can play it".
     *
     * @return array{counting: 'here'|'going', person_ids: list<int>, day_word: 'tonight'|'today'}|null
     */
    private function tonight(): ?array
    {
        $jam = PartCoverage::tonightJam();

        return $jam === null ? null : [...PartCoverage::tonightPeople($jam), 'day_word' => $jam->dayWord()];
    }

    /** @return array{id: int, name: string} */
    private static function part(Part $part): array
    {
        return ['id' => $part->id, 'name' => $part->name];
    }

    /**
     * The parts offered as "I can play this" chips: the parts listed on the song, in order (the
     * default parts when it has none of its own), then any other part you'd already said you play on
     * it, so you can take it off.
     *
     * @param  Collection<int, Capability>  $yours
     * @return list<array{id: int, name: string}>
     */
    private function offeredParts(Collection $yours): array
    {
        return AddSong::partsFor($this->resource)
            ->concat($yours->pluck('part')->sortBy(['position', 'name']))
            ->unique('id')
            ->map(fn (Part $part): array => ['id' => (int) $part->id, 'name' => $part->name])
            ->values()
            ->all();
    }

    /**
     * Who said they can play each part, the song's usual parts first and you first among them.
     *
     * @param  Collection<int, Capability>  $capabilities
     * @param  Collection<int, Part>  $usualParts
     * @return list<array{part: array{id: int, name: string}, people: list<PersonResource>}>
     */
    private function players(Collection $capabilities, Collection $usualParts, ?int $viewerId): array
    {
        $order = $usualParts->pluck('id')->flip();

        return $capabilities->groupBy('part_id')
            ->map(fn (Collection $group): array => [
                'part' => self::part($group->first()->part),
                'people' => $group->sortBy(fn (Capability $capability): int => $capability->person_id === $viewerId ? 0 : 1)
                    ->map(fn (Capability $capability): PersonResource => new PersonResource($capability->person))
                    ->values()
                    ->all(),
                'order' => [$order[$group->first()->part_id] ?? 1000, $group->first()->part->position],
            ])
            ->sortBy('order')
            ->map(fn (array $row): array => ['part' => $row['part'], 'people' => $row['people']])
            ->values()
            ->all();
    }

    /**
     * Every set it was played in, newest first; the page shows five and unfolds the rest (agreed 2026-12-29).
     *
     * @return array{count: int, since: string|null, sets: list<array{set_id: int, set: string, jam_id: int|null, jam: string|null, played_at: string}>}
     */
    private function played(): array
    {
        $plays = SetSong::query()
            ->where('song_id', $this->id)
            ->whereNotNull('played_at')
            ->whereHas('set')
            ->with('set.jam');

        return [
            'count' => (clone $plays)->count(),
            'since' => (clone $plays)->min('played_at') === null ? null : $this->asIso((clone $plays)->min('played_at')),
            'sets' => (clone $plays)->latest('played_at')->get()->map(fn (SetSong $setSong): array => [
                'set_id' => $setSong->set_id,
                'jam_id' => $setSong->set->jam_id,
                'jam' => $setSong->set->jam?->name,
                'set' => $setSong->set->name,
                'played_at' => $setSong->played_at->toIso8601String(),
            ])->all(),
        ];
    }

    /**
     * The sets it's on that haven't played it yet: at a jam that hasn't finished, in jam order, then
     * planned sets you can see (agreed 2026-12-29).
     *
     * @return list<array{set_id: int, set: string, jam_id: int|null, jam: string|null, starts_on: string|null}>
     */
    private function comingUp(GateContract $gate): array
    {
        return SetSong::query()
            ->where('song_id', $this->id)
            ->whereNull('played_at')
            ->whereHas('set', fn (Builder $set) => $set->whereNull('played_at')->where(fn (Builder $set) => $set->whereNull('jam_id')->orWhereHas('jam', fn (Builder $jam) => $jam
                ->where('status', '!=', JamStatus::Finished->value)
                ->where('starts_on', '>=', today()->toDateString()))))
            ->with(['set.jam', 'set.collaborators'])
            ->get()
            ->filter(fn (SetSong $setSong): bool => $gate->allows('view', $setSong->set))
            ->sortBy(fn (SetSong $setSong): array => [$setSong->set->jam?->starts_on->toDateString() ?? '9999', $setSong->set->position, $setSong->set_id])
            ->map(fn (SetSong $setSong): array => [
                'set_id' => $setSong->set_id,
                'set' => $setSong->set->name,
                'jam_id' => $setSong->set->jam_id,
                'jam' => $setSong->set->jam?->name,
                'starts_on' => $setSong->set->jam?->starts_on->toDateString(),
            ])
            ->values()
            ->all();
    }

    private function asIso(mixed $value): string
    {
        return Carbon::parse($value)->toIso8601String();
    }

    /**
     * Sets you run that haven't happened yet (at upcoming jams, or planned), whether this song is on
     * each already, and which other set at the same jam already has it (it can still go on).
     *
     * @return list<array{id: int, name: string, jam_id: int|null, jam: string|null, starts_on: string|null, is_on_it: bool, also_on: string|null}>
     */
    private function yourSets(?Person $viewer): array
    {
        if ($viewer === null) {
            return [];
        }

        $sets = Set::query()
            ->where(fn (Builder $set) => $set->where('owner_person_id', $viewer->id)->orWhereHas('collaborators', fn (Builder $people) => $people->whereKey($viewer->id)))
            ->where(fn (Builder $set) => $set->whereNull('jam_id')->orWhereHas('jam', fn (Builder $jam) => $jam
                ->where('status', '!=', JamStatus::Finished->value)
                ->where('starts_on', '>=', today()->toDateString())))
            ->whereNull('played_at')
            ->with('jam')
            ->withExists(['setSongs as has_song' => fn (Builder $setSongs) => $setSongs->where('song_id', $this->id)])
            ->get();

        $withTheSong = Set::query()
            ->whereIn('jam_id', $sets->pluck('jam_id')->filter()->unique())
            ->whereHas('setSongs', fn (Builder $setSongs) => $setSongs->where('song_id', $this->id))
            ->orderBy('position')
            ->get(['id', 'jam_id', 'name'])
            ->groupBy('jam_id');

        return $sets
            ->sortBy(fn (Set $set): string => $set->jam?->starts_on->toDateString() ?? '9999')
            ->map(fn (Set $set): array => [
                'id' => $set->id,
                'name' => $set->name,
                'jam_id' => $set->jam_id,
                'jam' => $set->jam?->name,
                'starts_on' => $set->jam?->starts_on->toDateString(),
                'is_on_it' => (bool) $set->has_song,
                'also_on' => $set->jam_id === null ? null : $withTheSong->get($set->jam_id)?->firstWhere(fn (Set $other): bool => $other->id !== $set->id)?->name,
            ])
            ->values()
            ->all();
    }

    /** @return array{id: int, name: string, starts_on: string}|null */
    private function newSetJam(Request $request): ?array
    {
        $jam = Jam::query()
            ->where('status', '!=', JamStatus::Finished->value)
            ->where('starts_on', '>=', today()->toDateString())
            ->orderBy('starts_on')
            ->first();

        return $jam !== null && Gate::forUser($request->user())->allows('start', [Set::class, $jam])
            ? ['id' => $jam->id, 'name' => $jam->name, 'starts_on' => $jam->starts_on->toDateString()]
            : null;
    }
}
