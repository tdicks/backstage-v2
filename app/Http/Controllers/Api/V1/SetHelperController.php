<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\Helpers;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddHelperRequest;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Person;
use App\Models\Set;
use Illuminate\Http\Request;

class SetHelperController extends Controller
{
    /**
     * Adds someone with an account to help run the set (the set's owner).
     */
    public function store(AddHelperRequest $request, Set $set, Helpers $helpers): SheetSetResource
    {
        $person = Person::query()->findOrFail($request->validated('person_id'));

        return new SheetSetResource(Set::loadForSheet($helpers->add($request->user(), $set, $person), $request->user()->person));
    }

    /**
     * Takes a helper off the set (the owner), or stops you helping.
     */
    public function destroy(Request $request, Set $set, Person $person, Helpers $helpers): SheetSetResource
    {
        return new SheetSetResource(Set::loadForSheet($helpers->remove($request->user(), $set, $person), $request->user()->person));
    }
}
