<?php

namespace App\Http\Middleware;

use App\Support\AppBuild;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Says which build of the front end is live on every response (see AppBuild). */
class SendAppBuild
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $response->headers->set(AppBuild::HEADER, AppBuild::id());

        return $response;
    }
}
