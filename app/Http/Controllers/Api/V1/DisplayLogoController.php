<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Displays\DisplayLogo;
use App\Http\Controllers\Controller;
use Illuminate\Http\Response;

class DisplayLogoController extends Controller
{
    /**
     * The logo displays show when no jam is on. Displays don't sign in, so anyone may load it. An
     * SVG can't run anything: it's sent with a policy that allows no scripts.
     */
    public function __invoke(DisplayLogo $logo): Response
    {
        $path = $logo->path();
        abort_if($path === null, 404);

        $bytes = $logo->disk()->get($path);
        abort_if($bytes === null, 404);

        return response($bytes, headers: [
            'Content-Type' => $logo->contentType($path),
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
