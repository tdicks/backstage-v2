<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\JamStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\JamResource;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class JamController extends Controller
{
    /**
     * Every jam: in session first, then upcoming (soonest first), then finished (latest first).
     * Each says how many songs the person looking is down for.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $personId = $request->user()->person->id;

        $jams = Jam::query()
            ->withCount('sets')
            ->addSelect(['your_song_count' => DB::table('slots')
                ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
                ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                ->whereColumn('sets.jam_id', 'jams.id')
                ->where('slots.person_id', $personId)
                ->whereNull(['slots.deleted_at', 'set_songs.deleted_at', 'sets.deleted_at'])
                ->selectRaw('count(distinct slots.set_song_id)'),
            ])
            ->with(['attendances' => fn ($query) => $query->where('person_id', $personId)])
            ->get()
            ->sortBy(fn (Jam $jam): array => match ($jam->status) {
                JamStatus::InSession => [0, $jam->starts_on->timestamp],
                JamStatus::Upcoming => [1, $jam->starts_on->timestamp],
                JamStatus::Finished => [2, -$jam->starts_on->timestamp],
            })
            ->values();

        return JamResource::collection($jams);
    }

    /**
     * A jam's sheet: its sets in running order, their songs and slots.
     */
    public function show(Request $request, Jam $jam): JamSheetResource
    {
        Gate::authorize('view', $jam);

        $jam->load([
            'host',
            'attendances' => fn ($query) => $query->where('person_id', $request->user()->person->id),
            'sets.owner',
            'sets.setSongs.song',
            'sets.setSongs.slots.part',
            'sets.setSongs.slots.person.attendances' => fn ($query) => $query->where('jam_id', $jam->id),
        ]);

        return new JamSheetResource($jam);
    }
}
