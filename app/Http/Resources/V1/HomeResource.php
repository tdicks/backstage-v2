<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Slot;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Home for one person: what needs them, their next jam, gaps they could fill, and what changed.
 *
 * @property array{needs_you: list<array{kind: 'swap-ask'|'slot-ask'|'free-part', id: int, slot_id: int, version: int, is_still_free: bool, from: string|null, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null}>, next_jam: array{jam: Jam, parts: list<array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool}>}|null, gaps: array{slots: Collection<int, Slot>, reasons: array<int, string>, set_scores: array<int, float>}, since: Collection<int, Notice>, earlier: Collection<int, Notice>, last_visit_at: CarbonInterface|null} $resource
 */
class HomeResource extends JsonResource
{
    /**
     * @return array{needs_you: AnonymousResourceCollection, next_jam: JamResource|null, your_parts: AnonymousResourceCollection, gaps: Collection<int, Slot>, since: AnonymousResourceCollection, earlier: AnonymousResourceCollection, last_visit_at: string|null}
     */
    public function toArray(Request $request): array
    {
        $next = $this->resource['next_jam'];

        return [
            'needs_you' => NeedsYouResource::collection($this->resource['needs_you']),
            'next_jam' => $next === null ? null : new JamResource($next['jam']),
            // Who else is going, for the same going line as the jam's sheet (agreed 2026-12-23).
            'your_parts' => YourPartResource::collection($next === null ? [] : $next['parts']),
            // Grouped by set as on Parts you could play (agreed 2026-12-28); `total` counts parts, for "All 9".
            'gaps' => new HomeGapsResource($this->resource['gaps']['slots'], $next === null ? null : $next['jam']->id, $this->resource['gaps']['reasons'], $this->resource['gaps']['set_scores']),
            'since' => NoticeResource::collection($this->resource['since']),
            // Already seen (agreed 2026-12-29): the latest two, under "Earlier".
            'earlier' => NoticeResource::collection($this->resource['earlier']),
            'last_visit_at' => $this->resource['last_visit_at']?->toIso8601String(),
        ];
    }
}
