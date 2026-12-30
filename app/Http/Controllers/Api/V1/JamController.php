<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Jams\AddJam;
use App\Actions\Jams\DeleteJam;
use App\Actions\Jams\UpdateJam;
use App\Enums\JamStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddJamRequest;
use App\Http\Requests\Api\V1\DeleteJamRequest;
use App\Http\Requests\Api\V1\JamsRequest;
use App\Http\Requests\Api\V1\UpdateJamRequest;
use App\Http\Resources\V1\JamResource;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Support\JamCards;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class JamController extends Controller
{
    /**
     * Every jam: in session first, then upcoming (soonest first), then finished (latest first).
     * Each says how many songs the person looking is down for, how many parts are still free on
     * sets taking names, and how many songs were played. `abilities.add_jam` says whether they may add one.
     * `search` finds jams by
     * name, venue, their sets or the songs on them, past ones too; each found other than by its
     * name says `found_by`, such as "song: Superstition (Stevie Wonder)" (agreed 2026-12-30,
     * board T3 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu).
     */
    public function index(JamsRequest $request): AnonymousResourceCollection
    {
        $personId = $request->user()->person->id;
        $search = $request->search();
        $like = '%'.mb_strtolower($search).'%';

        $jams = Jam::query()
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $matches) => $matches
                ->whereRaw('lower(jams.name) like ?', [$like])
                ->orWhereHas('venue', fn (Builder $venue) => $venue->whereRaw('lower(name) like ?', [$like]))
                ->orWhereHas('sets', fn (Builder $set) => $set->whereRaw('lower(sets.name) like ?', [$like]))
                ->orWhereHas('sets.setSongs.song', fn (Builder $song) => $song->whereRaw('lower(title) like ?', [$like])->orWhereRaw('lower(artist) like ?', [$like])))
                ->with('sets.setSongs.song'))
            ->withCount('sets')
            ->withListCounts()
            ->addSelect(['your_song_count' => DB::table('slots')
                ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
                ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                ->whereColumn('sets.jam_id', 'jams.id')
                ->where('slots.person_id', $personId)
                ->whereNull(['slots.deleted_at', 'set_songs.deleted_at', 'sets.deleted_at'])
                ->selectRaw('count(distinct slots.set_song_id)'),
                // Of those, the ones that got played: "you played 9" on a finished jam (agreed 2026-12-23).
                'your_played_song_count' => DB::table('slots')
                    ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
                    ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                    ->whereColumn('sets.jam_id', 'jams.id')
                    ->where('slots.person_id', $personId)
                    ->whereNotNull('set_songs.played_at')
                    ->whereNull(['slots.deleted_at', 'set_songs.deleted_at', 'sets.deleted_at'])
                    ->selectRaw('count(distinct slots.set_song_id)'),
            ])
            ->with(['venue', 'attendances' => fn ($query) => $query->where('person_id', $personId)])
            ->get()
            ->sortBy(fn (Jam $jam): array => match ($jam->status) {
                JamStatus::InSession => [0, $jam->starts_on->timestamp],
                JamStatus::Upcoming => [1, $jam->starts_on->timestamp],
                JamStatus::Finished => [2, -$jam->starts_on->timestamp],
            })
            ->values();

        JamCards::attach($jams, $request->user()->person);

        if ($search !== '') {
            $jams->each(fn (Jam $jam) => $jam->setAttribute('found_by', self::foundBy($jam, mb_strtolower($search))));
        }

        return JamResource::collection($jams)->additional([
            'abilities' => ['add_jam' => Gate::allows('create', Jam::class)],
        ]);
    }

    /**
     * Adds a jam once it has a date. Admins only.
     */
    public function store(AddJamRequest $request, AddJam $addJam): JamSheetResource
    {
        $jam = $addJam->handle($request->user(), $request->details());

        return new JamSheetResource(Jam::loadForSheet($jam, $request->user()->person));
    }

    /**
     * Changes a jam's name, date, time, venue, host, description or whether sign-ups are open.
     * 409 with the jam as it is now if someone else changed it first.
     */
    public function update(UpdateJamRequest $request, Jam $jam, UpdateJam $updateJam): JamSheetResource
    {
        return new JamSheetResource($updateJam->handle($request->user(), $jam, $request->version(), $request->changes()));
    }

    /**
     * Deletes a jam and its sets. The jam's name must be typed to confirm.
     */
    public function destroy(DeleteJamRequest $request, Jam $jam, DeleteJam $deleteJam): Response
    {
        $deleteJam->handle($request->user(), $jam);

        return response()->noContent();
    }

    /**
     * A jam's sheet: its sets in running order, their songs and slots.
     */
    public function show(Request $request, Jam $jam): JamSheetResource
    {
        Gate::authorize('view', $jam);

        return new JamSheetResource(Jam::loadForSheet($jam, $request->user()->person));
    }

    /** Why a jam was found, when it isn't its name: its venue, a set on it, or a song in one. */
    private static function foundBy(Jam $jam, string $search): ?string
    {
        if (str_contains(mb_strtolower($jam->name), $search)) {
            return null;
        }

        if ($jam->venue !== null && str_contains(mb_strtolower($jam->venue->name), $search)) {
            return 'at '.$jam->venue->name;
        }

        $set = $jam->sets->first(fn (Set $set): bool => str_contains(mb_strtolower($set->name), $search));

        if ($set !== null) {
            return 'set: '.$set->name;
        }

        $song = $jam->sets->flatMap(fn (Set $set) => $set->setSongs)->map(fn (SetSong $setSong) => $setSong->song)
            ->first(fn ($song): bool => $song !== null && (str_contains(mb_strtolower($song->title), $search) || str_contains(mb_strtolower((string) $song->artist), $search)));

        return $song === null ? null : 'song: '.$song->title.($song->artist ? ' ('.$song->artist.')' : '');
    }
}
