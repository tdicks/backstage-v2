<?php

namespace App\Http\Resources\V1;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Your invite for tonight: the link the QR code holds, and when it stops working.
 *
 * @property array{token: string, expires_at: CarbonImmutable} $resource
 */
class InviteResource extends JsonResource
{
    /**
     * @return array{url: string, expires_at: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'url' => (string) url('/join').'?'.http_build_query(['invite' => (string) $this->resource['token']]),
            'expires_at' => (string) $this->resource['expires_at']->toIso8601String(),
        ];
    }
}
