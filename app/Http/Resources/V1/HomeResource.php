<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Slot;
use App\Support\Home;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Home for one person: what needs them, their next jam, gaps they could fill, and what changed.
 *
 * @property array{needs_you: list<array{kind: 'swap-ask'|'slot-ask', id: int, slot_id: int, from: string, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null}>, next_jam: array{jam: Jam, parts: list<array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool}>}|null, gaps: Collection<int, Slot>, since: Collection<int, Notice>} $resource
 */
class HomeResource extends JsonResource
{
    /**
     * @return array{needs_you: AnonymousResourceCollection, next_jam: JamResource|null, next_jam_going: array{count: int, faces: list<PersonResource>}|null, your_parts: AnonymousResourceCollection, gaps: array{total: int, jam_ids: list<int>, shown: AnonymousResourceCollection}, since: AnonymousResourceCollection}
     */
    public function toArray(Request $request): array
    {
        $next = $this->resource['next_jam'];

        $gapJamIds = collect($this->resource['gaps'])->map(fn (Slot $slot): int => (int) $slot->setSong->set->jam_id)->unique()->values()->all();

        return [
            'needs_you' => NeedsYouResource::collection($this->resource['needs_you']),
            'next_jam' => $next === null ? null : new JamResource($next['jam']),
            // Who else is going, for the same going line as the jam's sheet (agreed 2026-12-23).
            'next_jam_going' => $next === null ? null : JamSheetResource::goingFrom($next['going'], $request->user()?->person?->id),
            'your_parts' => YourPartResource::collection($next === null ? [] : $next['parts']),
            'gaps' => [
                'total' => (int) $this->resource['gaps']->count(),
                // Which jams the gaps are at, so "9 more" can open the one sheet they're all on.
                'jam_ids' => $gapJamIds,
                'shown' => GapResource::collection($this->resource['gaps']->take(Home::GAPS_SHOWN)),
            ],
            'since' => NoticeResource::collection($this->resource['since']),
        ];
    }
}
