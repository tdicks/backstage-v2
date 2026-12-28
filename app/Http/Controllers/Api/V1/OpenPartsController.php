<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\OpenPartsResource;
use App\Support\OpenParts;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OpenPartsController extends Controller
{
    /**
     * Parts you could play: every open part you could sign up for, by set, with who's on each set.
     */
    public function show(Request $request, OpenParts $openParts): OpenPartsResource
    {
        $user = $request->user();
        $person = $user->person;

        return new OpenPartsResource([
            'slots' => $openParts->for($user, $person),
            'your_part_ids' => DB::table('person_parts')->where('person_id', $person->id)->pluck('part_id')->map(fn ($id): int => (int) $id)->all(),
        ]);
    }
}
