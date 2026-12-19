<?php

namespace App\Support\People;

use App\Models\Person;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Written-in guests grouped by name (v1's import made one per name per jam), with what the back
 * office shows about each name and the member it most looks like.
 */
class GuestNames
{
    /** How a name is compared: case, spacing and stray punctuation ignored. */
    public static function key(string $name): string
    {
        return Str::of($name)->lower()->replaceMatches('/[^\p{L}\p{N} ]+/u', ' ')->squish()->toString();
    }

    /**
     * One guest per name, the first written in, to stand for the rest.
     *
     * @return Builder<Person>
     */
    public static function query(): Builder
    {
        $firsts = Person::query()->guests()->get(['id', 'name'])
            ->groupBy(fn (Person $guest): string => self::key($guest->name))
            ->map(fn (Collection $same): int => (int) $same->min('id'));

        return Person::query()->guests()->whereKey($firsts->values()->all());
    }

    /** @return Collection<int, Person> every guest written in under this guest's name */
    public static function sameName(Person $guest): Collection
    {
        $key = self::key($guest->name);

        return Person::query()->guests()->get()->filter(fn (Person $each): bool => self::key($each->name) === $key)->values();
    }

    /**
     * Slots, jams and the last jam for every guest name.
     *
     * @return array<string, array{slots: int, jams: int, last: CarbonImmutable|null}>
     */
    public static function stats(): array
    {
        return once(function (): array {
            $rows = DB::table('slots')
                ->join('people', 'people.id', '=', 'slots.person_id')
                ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
                ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                ->leftJoin('jams', 'jams.id', '=', 'sets.jam_id')
                ->whereNull('people.user_id')
                ->whereNull('people.anonymised_at')
                ->whereNull('people.merged_into_person_id')
                ->whereNull('slots.deleted_at')
                ->get(['people.name', 'sets.jam_id', 'jams.starts_on']);

            return $rows->groupBy(fn (object $row): string => self::key($row->name))
                ->map(fn ($same): array => [
                    'slots' => $same->count(),
                    'jams' => $same->pluck('jam_id')->filter()->unique()->count(),
                    'last' => ($last = $same->pluck('starts_on')->filter()->max()) ? CarbonImmutable::parse($last) : null,
                ])->all();
        });
    }

    /**
     * The member a guest name most looks like, as a hint: the same name, a member whose name
     * starts with it ("Sam" → "Sam Taylor"), or one letter off.
     */
    public static function lookalike(string $name): ?Person
    {
        $key = self::key($name);

        if ($key === '') {
            return null;
        }

        $members = once(fn () => Person::query()
            ->whereHas('user', fn (Builder $user) => $user->whereNull('removed_at'))
            ->whereNull('anonymised_at')
            ->get(['id', 'name', 'user_id']));

        return $members->first(fn (Person $member): bool => self::key($member->name) === $key)
            ?? $members->first(fn (Person $member): bool => str_starts_with(self::key($member->name), $key.' '))
            ?? $members->first(fn (Person $member): bool => levenshtein(self::key($member->name), $key) <= 1);
    }

    /** @return array<int, string> members to match to, by person id */
    public static function memberOptions(): array
    {
        return Person::query()
            ->whereHas('user', fn (Builder $user) => $user->whereNull('removed_at'))
            ->whereNull('anonymised_at')
            ->orderBy('name')
            ->with('user:id,email')
            ->get()
            ->mapWithKeys(fn (Person $member): array => [$member->id => $member->name.' ('.$member->user?->email.')'])
            ->all();
    }
}
