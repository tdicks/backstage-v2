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
        ]);
    }

    /**
     * "Clear": everything under "Since you last looked" has been seen.
     */
    public function seen(Request $request): Response
    {
        Notice::query()->where('person_id', $request->user()->person->id)->unread()->update(['read_at' => now()]);

        return response()->noContent();
    }
}
