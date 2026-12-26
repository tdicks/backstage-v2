<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\People\PeoplePhotos;
use App\Http\Controllers\Controller;
use App\Models\Person;
use Illuminate\Http\Response;

class PersonPhotoController extends Controller
{
    /**
     * A person's photo, for signed-in members only. Its address changes with each new photo, so it
     * can be kept for a long time. Photos are small (about 40KB), so they're sent whole.
     */
    public function __invoke(Person $person, PeoplePhotos $photos): Response
    {
        abort_if($person->photo_path === null || $person->isAnonymised(), 404);

        $photo = $photos->disk()->get($person->photo_path);
        abort_if($photo === null, 404);

        return response($photo, headers: [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'private, max-age=31536000, immutable',
        ]);
    }
}
