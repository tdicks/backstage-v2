<?php

namespace App\Http\Resources\V1;

use App\Enums\NoticeGroup;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One group of notifications and whether it goes to your phone.
 *
 * @property NoticeGroup $resource
 */
class NotificationSettingResource extends JsonResource
{
    /**
     * @return array{group: 'asks'|'answers'|'parts'|'sets'|'jams', label: string, description: string, phone: bool}
     */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $request->user();

        return [
            'group' => $this->resource->value,
            'label' => $this->resource->label(),
            'description' => $this->resource->description(),
            'phone' => $user->wantsOnPhone($this->resource),
        ];
    }
}
