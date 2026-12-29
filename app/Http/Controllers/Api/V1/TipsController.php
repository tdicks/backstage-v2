<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SeenTipsRequest;
use App\Http\Requests\Api\V1\UpdateTipsRequest;
use App\Http\Resources\V1\MeResource;
use Illuminate\Http\Request;

/**
 * Intro tips (agreed 2026-12-29): Home asks once whether you'd like them, then each page with tips
 * shows them the first time you open it. Kept on the account, so a new phone doesn't repeat them.
 */
class TipsController extends Controller
{
    /**
     * Tips on or off.
     */
    public function update(UpdateTipsRequest $request): MeResource
    {
        $request->user()->forceFill(['tips' => $request->boolean('on')])->save();

        return new MeResource($request->user());
    }

    /**
     * One page's tips have been seen: put away, or read to the end.
     */
    public function seen(SeenTipsRequest $request): MeResource
    {
        $user = $request->user();
        $seen = $user->tips_seen ?? [];

        if (! in_array($request->page()->value, $seen, true)) {
            $user->forceFill(['tips_seen' => [...$seen, $request->page()->value]])->save();
        }

        return new MeResource($user);
    }

    /**
     * "Show all tips again": every page shows its tips once more.
     */
    public function again(Request $request): MeResource
    {
        $request->user()->forceFill(['tips' => true, 'tips_seen' => []])->save();

        return new MeResource($request->user());
    }
}
