<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\DisplayScreenResource;
use App\Models\Display;

class DisplayScreenController extends Controller
{
    /**
     * What a display by the stage shows now. Displays don't sign in: the hard-to-guess code in
     * their address is the key, and a reset code answers 404.
     */
    public function __invoke(string $code): DisplayScreenResource
    {
        $display = Display::query()->where('code', $code)->first();
        abort_if($display === null, 404, 'This display has moved.');

        return new DisplayScreenResource($display);
    }
}
