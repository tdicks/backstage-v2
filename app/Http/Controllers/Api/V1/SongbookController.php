<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Songbook\AnswerSuggestions;
use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\SayICanPlay;
use App\Actions\Songbook\SuggestStandard;
use App\Actions\Songbook\UpdateSong;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SongbookRequest;
use App\Http\Requests\Api\V1\SongPartsRequest;
use App\Http\Requests\Api\V1\UpdateSongRequest;
use App\Http\Resources\V1\SongbookSongResource;
use App\Http\Resources\V1\SongPageResource;
use App\Models\Song;
use App\Support\Songbook\PartCoverage;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class SongbookController extends Controller
{
    /** Songs a page of the songbook holds. */
    private const PER_PAGE = 50;

    /**
     * The songbook, 50 songs a page. Tabs: all, standards, yours (songs you said you can play),
     * tonight (songs the people at tonight's jam can play) and, for admins, suggested (songs
     * suggested as standards). Orders (agreed 2026-12-22): az by title, artist (then title), played
     * (most performed first, ties to the latest), known (most people who can play it first; on
     * tonight only the people there). Titles and artists sort without a leading "The", titles also
     * without "A" or "An". `meta.counts` has each tab's size (suggested is null for everyone but
     * admins); `meta.letters` says which page each first letter starts on, for the letter rail.
     */
    public function index(SongbookRequest $request, SongNormaliser $normaliser): AnonymousResourceCollection
    {
        $user = $request->user();
        $personId = $user->person?->id;
        $tonight = PartCoverage::tonightJam();
        $people = $tonight === null ? null : PartCoverage::tonightPeople($tonight);
        $tab = match (true) {
            $request->tab() === 'suggested' && ! $user->is_admin => 'all',
            $request->tab() === 'tonight' && $people === null => 'all',
            default => $request->tab(),
        };
        $search = $request->search();
        $hereIds = $people['person_ids'] ?? [];

        $tabs = [
            'all' => fn (Builder $query): Builder => $query,
            'standards' => fn (Builder $query): Builder => $query->where('is_standard', true),
            'yours' => fn (Builder $query): Builder => $query->whereHas('capabilities', fn (Builder $capabilities) => $capabilities->where('person_id', $personId)),
            'suggested' => fn (Builder $query): Builder => $query->whereHas('standardSuggestions', fn (Builder $suggestions) => $suggestions->whereNull('answered_at')),
            'tonight' => fn (Builder $query): Builder => $query->whereHas('capabilities', fn (Builder $capabilities) => $capabilities->whereIn('person_id', $hereIds)),
        ];

        $order = $request->order();
        $listed = fn (): Builder => $tabs[$tab](Song::query())
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $match) => $match
                ->where('normalised_title', 'like', '%'.$normaliser->title($search).'%')
                ->orWhere('normalised_artist', 'like', '%'.$normaliser->artist($search).'%')));
        $inOrder = fn (Builder $query): Builder => match ($order) {
            'artist' => $query->orderBy('normalised_artist')->orderByRaw(self::TITLE_KEY)->orderBy('songs.id'),
            'played' => $query->orderByDesc('played_count')->orderByDesc('last_played_at')->orderByRaw(self::TITLE_KEY)->orderBy('songs.id'),
            'known' => $query->orderByDesc('known_count')->orderByRaw(self::TITLE_KEY)->orderBy('songs.id'),
            default => $query->orderByRaw(self::TITLE_KEY)->orderBy('songs.id'),
        };
        $knownCount = fn (Builder $query): Builder => $query->withCount(['capabilities as known_count' => fn (Builder $capabilities) => $capabilities
            ->when($tab === 'tonight', fn (Builder $here) => $here->whereIn('person_id', $hereIds))
            ->whereHas('person', fn (Builder $person) => $person->whereNull('anonymised_at')->whereNull('merged_into_person_id'))
            ->select(DB::raw('count(distinct person_id)'))]);

        $songs = $inOrder($knownCount($listed()->withPlays()))
            ->with([
                'capabilities' => fn ($capabilities) => $capabilities->where('person_id', $personId)->with('part'),
                ...($tab === 'suggested' ? ['standardSuggestions' => fn ($suggestions) => $suggestions->whereNull('answered_at')->with('person')] : []),
            ])
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        // A–Z and Artist sort the whole list once more, lightly, for the rail's letters and each
        // artist's song count.
        $everyListed = in_array($order, ['az', 'artist'], true)
            ? $inOrder($listed()->select(['songs.id', 'songs.normalised_title', 'songs.normalised_artist']))->get()
            : new Collection;
        $letterOf = fn (Song $song): string => self::firstLetter($order === 'artist'
            ? (string) $song->normalised_artist
            : (string) preg_replace('/^an? /', '', (string) $song->normalised_title));
        $songsByArtist = $everyListed->countBy(fn (Song $song): string => (string) $song->normalised_artist);
        $songs->getCollection()->each(function (Song $song) use ($order, $letterOf, $songsByArtist): void {
            $song->setAttribute('sort_letter', in_array($order, ['az', 'artist'], true) ? $letterOf($song) : null);
            $song->setAttribute('artist_song_count', $order === 'artist' ? $songsByArtist->get((string) $song->normalised_artist, 1) : null);
        });

        $coverage = PartCoverage::forSongs($songs->getCollection(), $personId, $tab === 'tonight' ? $hereIds : null);
        $songs->getCollection()->each(fn (Song $song) => $song->setAttribute('part_coverage', $coverage[$song->id]));

        return SongbookSongResource::collection($songs)->additional(['meta' => ['counts' => [
            'all' => Song::query()->count(),
            'standards' => $tabs['standards'](Song::query())->count(),
            'yours' => $tabs['yours'](Song::query())->count(),
            'suggested' => $user->is_admin ? $tabs['suggested'](Song::query())->count() : null,
            'tonight' => $people === null ? null : $tabs['tonight'](Song::query())->count(),
        ], 'letters' => $everyListed->values()
            ->map(fn (Song $song, int $index): array => ['letter' => $letterOf($song), 'page' => intdiv($index, self::PER_PAGE) + 1])
            ->unique('letter')
            ->values()
            ->all(),
            'tonight' => $tonight === null || $people === null ? null : [
                'jam_id' => $tonight->id,
                'name' => $tonight->name,
                'day_word' => $tonight->dayWord(),
                'people' => count($people['person_ids']),
                'counting' => $people['counting'],
            ]]]);
    }

    /** The title as it sorts: normalised (so already without "The"), and without "A" or "An". */
    private const TITLE_KEY = "case when normalised_title like 'a %' then substr(normalised_title, 3) when normalised_title like 'an %' then substr(normalised_title, 4) else normalised_title end";

    /** A sort key's first letter, upper case, or "#" when it starts with anything else. */
    private static function firstLetter(string $key): string
    {
        $first = strtoupper(substr($key, 0, 1));

        return ctype_alpha($first) ? $first : '#';
    }

    /**
     * A song's page.
     */
    public function show(Song $song): SongPageResource
    {
        return new SongPageResource($song->load(['usualParts', 'addedBy']));
    }

    /**
     * Fixes the title or artist (whoever added the song, and admins). 422 if it would then be a
     * song already in the songbook.
     */
    public function update(UpdateSongRequest $request, Song $song, UpdateSong $updateSong): SongPageResource
    {
        $updateSong->handle($request->user(), $song, $request->validated());

        return $this->show($song);
    }

    /**
     * Sets the song's usual parts, in order: what a new set starts with.
     */
    public function usualParts(SongPartsRequest $request, Song $song, UpdateSong $updateSong): SongPageResource
    {
        $updateSong->usualParts($request->user(), $song, $request->partIds());

        return $this->show($song);
    }

    /**
     * "I can play this": the parts you can play on this song, from the parts listed on it. 422 for a
     * part that isn't listed (one you'd already said you play can still be taken off).
     */
    public function myParts(SongPartsRequest $request, Song $song, SayICanPlay $sayICanPlay): SongPageResource
    {
        $sayICanPlay->handle($request->user(), $song, $request->partIds());

        return $this->show($song);
    }

    /**
     * Marks the song as a standard (admins), answering its suggestions and telling who suggested it.
     */
    public function markStandard(Request $request, Song $song, MarkStandard $markStandard): SongPageResource
    {
        $markStandard->handle($request->user(), $song, true);

        return $this->show($song);
    }

    /**
     * Not a standard any more (admins). Soon after marking it (Undo), its suggestions reopen.
     */
    public function notStandard(Request $request, Song $song, MarkStandard $markStandard): SongPageResource
    {
        $markStandard->handle($request->user(), $song, false);

        return $this->show($song);
    }

    /**
     * "Suggest as a standard".
     */
    public function suggest(Request $request, Song $song, SuggestStandard $suggestStandard): SongPageResource
    {
        $suggestStandard->handle($request->user(), $song);

        return $this->show($song);
    }

    /**
     * Takes your suggestion back (also its Undo).
     */
    public function takeBackSuggestion(Request $request, Song $song, SuggestStandard $suggestStandard): SongPageResource
    {
        $suggestStandard->takeBack($request->user(), $song);

        return $this->show($song);
    }

    /**
     * "Not now" on a suggested standard (admins). Nobody is told.
     */
    public function notNow(Request $request, Song $song, AnswerSuggestions $answerSuggestions): SongPageResource
    {
        $answerSuggestions->notNow($request->user(), $song);

        return $this->show($song);
    }

    /**
     * Undo for "Not now": reopens the suggestions it just answered.
     */
    public function reopenSuggestions(Request $request, Song $song, AnswerSuggestions $answerSuggestions): SongPageResource
    {
        $answerSuggestions->reopen($request->user(), $song);

        return $this->show($song);
    }
}
