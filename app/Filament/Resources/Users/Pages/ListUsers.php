<?php

namespace App\Filament\Resources\Users\Pages;

use App\Filament\Resources\Users\UserResource;
use App\Models\User;
use Filament\Resources\Pages\ListRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

class ListUsers extends ListRecords
{
    protected static string $resource = UserResource::class;

    /**
     * Who needs a look. Removed members only show under their own tab.
     *
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $present = fn (Builder $query): Builder => $query->whereNull('removed_at');
        $count = fn (callable $scope): int => $scope(User::query())->count();

        $tabs = [
            'everyone' => $present,
            'admins' => fn (Builder $query): Builder => $present($query)->where('is_admin', true),
            'unconfirmed' => fn (Builder $query): Builder => $present($query)->whereNull('email_verified_at'),
            'locked' => fn (Builder $query): Builder => $present($query)->whereNull('email_verified_at')->whereNot(fn (Builder $query) => $query->notLockedOut()),
            'cant_invite' => fn (Builder $query): Builder => $present($query)->where('can_invite', false),
            'hidden' => fn (Builder $query): Builder => $present($query)->whereHas('person', fn (Builder $people): Builder => $people->whereNotNull('hidden_at')),
            'removed' => fn (Builder $query): Builder => $query->whereNotNull('removed_at'),
        ];
        $labels = [
            'everyone' => 'Everyone',
            'admins' => 'Admins',
            'unconfirmed' => 'Email not confirmed',
            'locked' => 'Locked out',
            'cant_invite' => "Can't invite",
            'hidden' => 'Hidden',
            'removed' => 'Removed',
        ];

        return collect($tabs)->map(fn (callable $scope, string $key): Tab => Tab::make($labels[$key])
            ->modifyQueryUsing($scope)
            ->badge($count($scope)))->all();
    }
}
