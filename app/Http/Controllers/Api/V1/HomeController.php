<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\HomeResource;
use App\Models\Notice;
use App\Support\Home;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class HomeController extends Controller
{
    /**
     * Home: asks waiting on you, your next jam and parts, gaps you could fill, and what changed
     * since you last looked.
     */
    public function show(Request $request, Home $home): HomeResource
    {
        $user = $request->user();
        $person = $user->person;

        return new HomeResource([
            'needs_you' => $home->needsYou($person),
            'next_jam' => $home->nextJam($person),
            'gaps' => $home->gaps($user, $person),
            'since' => $home->since($person),
            'earlier' => $home->earlier($person),
            'last_visit_at' => $home->lastVisitAt($person),
        ]);
    }

    /**
     * Leaving Home: the notices it showed have been seen, and move under "Earlier" (agreed
     * 2026-12-29). `up_to` is the newest one shown, so news that came in meanwhile stays new.
     */
    public function seen(Request $request): Response
    {
        $validated = $request->validate(['up_to' => ['sometimes', 'integer', 'min:1']]);

        Notice::query()
            ->where('person_id', $request->user()->person->id)
            ->unread()
            ->when(isset($validated['up_to']), fn ($query) => $query->where('id', '<=', $validated['up_to']))
            ->update(['read_at' => now()]);

        return response()->noContent();
    }
}
