<?php

namespace App\Http\Middleware;

use App\Events\PlannedSetChanged;
use App\Events\SheetChanged;
use App\Support\Sheet\SheetJams;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * After a change through the API, tells everyone with an affected jam's sheet open to fetch it
 * again, and everyone with an affected planned set's page open (its own channel, agreed 2026-12-23). The jams come from the route's models, read before the change (a set being deleted or
 * moved off a jam) and after it (a set being put on one). Sent once the
 * response has gone, and a broadcasting failure never fails the request: polling still catches up.
 */
class BroadcastSheetChanges
{
    private const BEFORE = 'sheet_jams_before';

    private const PLANNED_BEFORE = 'planned_sets_before';

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethodSafe()) {
            $request->attributes->set(self::BEFORE, SheetJams::forRoute($request->route()));
            $request->attributes->set(self::PLANNED_BEFORE, SheetJams::plannedSetsForRoute($request->route()));
        }

        return $next($request);
    }

    public function terminate(Request $request, Response $response): void
    {
        if ($request->isMethodSafe() || ! $response->isSuccessful() || $request->user() === null) {
            return;
        }

        $jamIds = SheetJams::clean([
            ...$request->attributes->get(self::BEFORE, []),
            ...SheetJams::forRoute($request->route()),
        ]);
        $by = $request->user();

        $plannedSetIds = SheetJams::clean([
            ...$request->attributes->get(self::PLANNED_BEFORE, []),
            ...SheetJams::plannedSetsForRoute($request->route()),
        ]);

        $events = [
            ...array_map(fn (int $jamId): SheetChanged => new SheetChanged($jamId, $by), $jamIds),
            ...array_map(fn (int $setId): PlannedSetChanged => new PlannedSetChanged($setId, $by), $plannedSetIds),
        ];

        foreach ($events as $event) {
            try {
                broadcast($event)->toOthers();
            } catch (Throwable $exception) {
                report($exception);
            }
        }
    }
}
