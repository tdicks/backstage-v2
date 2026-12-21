<?php

namespace App\Exceptions;

use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use RuntimeException;

/**
 * The client's copy is out of date, or someone else got there first. Answers 409 with the
 * current resource and what happened in the sheet's words (api/concurrency-realtime-offline.md).
 * An expected answer, not a fault, so it isn't logged.
 */
class StaleVersion extends RuntimeException implements ShouldntReport
{
    public function __construct(public readonly JsonResource $current, string $message)
    {
        parent::__construct($message);
    }

    public function render(Request $request): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'data' => $this->current->resolve($request),
        ], 409);
    }
}
