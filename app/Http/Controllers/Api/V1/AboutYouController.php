<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\People\PeoplePhotos;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateAboutYouRequest;
use App\Http\Requests\Api\V1\UploadPhotoRequest;
use App\Http\Resources\V1\MeResource;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * You › About you (agreed 2026-12-26): your bio, your photo, and whether you show in People. What
 * you play has its own endpoints (`me/parts`).
 */
class AboutYouController extends Controller
{
    /**
     * Saves your bio and/or whether you show in People. An empty bio clears it.
     */
    public function update(UpdateAboutYouRequest $request): MeResource
    {
        $person = $request->user()->person;

        if ($request->has('bio')) {
            $bio = trim((string) $request->validated('bio'));
            $person->bio = $bio === '' ? null : $bio;
        }

        if ($request->has('show_in_people')) {
            $person->show_in_people = $request->boolean('show_in_people');
        }

        $person->save();

        return new MeResource($request->user());
    }

    /**
     * Your photo: a square cut from the middle of the picture you pick.
     */
    public function storePhoto(UploadPhotoRequest $request, PeoplePhotos $photos): MeResource
    {
        try {
            $photos->save($request->user()->person, $request->file('photo'));
        } catch (RuntimeException $problem) {
            throw ValidationException::withMessages(['photo' => $problem->getMessage()]);
        }

        return new MeResource($request->user());
    }

    /**
     * Back to your initials. Undo (`me/photo/back`) puts it back until you pick another.
     */
    public function destroyPhoto(Request $request, PeoplePhotos $photos): MeResource
    {
        $photos->remove($request->user()->person);

        return new MeResource($request->user());
    }

    /**
     * Undo for removing your photo.
     */
    public function restorePhoto(Request $request, PeoplePhotos $photos): MeResource
    {
        $photos->putBack($request->user()->person);

        return new MeResource($request->user());
    }
}
