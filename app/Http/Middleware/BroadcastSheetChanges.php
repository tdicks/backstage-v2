<?php

namespace App\Http\Middleware;

use App\Events\SheetChanged;
use App\Support\Sheet\SheetJams;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * After a change through the API, tells everyone with an affected jam's sheet open to fetch it
 * again. The jams come from the route's models, read before the change (a set being deleted or
 * moved off a jam) and after it (a set being put on one). Sent once the
 * response has gone, and a broadcasting failure never fails the request: polling still catches up.
 */
class BroadcastSheetChanges
{
    private const BEFORE = 'sheet_jams_before';

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethodSafe()) {
            $request->attributes->set(self::BEFORE, SheetJams::forRoute($request->route()));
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

        foreach ($jamIds as $jamId) {
            try {
                broadcast(new SheetChanged($jamId, $by))->toOthers();
            } catch (Throwable $exception) {
                report($exception);
            }
        }
    }
}
