<?php

use App\Enums\NoticeType;
use App\Filament\Resources\Notices\NoticeResource;
use App\Filament\Resources\Notices\Pages\ListNotices;
use App\Models\Notice;
use App\Models\User;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

it('lists what members were told, in the words they saw, and filters by cleared', function (): void {
    $sofie = User::factory()->create(['name' => 'Sofie Wren']);
    $sofie->person->update(['name' => 'Sofie Wren']);
    $told = Notice::factory()->for($sofie->person)->create([
        'type' => NoticeType::HelperAdded,
        'data' => ['actor' => 'Lee Morgan', 'set' => 'Soul corner', 'set_id' => 1, 'jam' => null, 'jam_id' => null],
    ]);
    $cleared = Notice::factory()->for($sofie->person)->create(['read_at' => now()]);

    Livewire::test(ListNotices::class)
        ->assertCanSeeTableRecords([$told, $cleared])
        ->assertSee('Lee Morgan added you as a collaborator on Soul corner')
        ->filterTable('cleared', false)
        ->assertCanSeeTableRecords([$told])
        ->assertCanNotSeeTableRecords([$cleared]);

    expect(NoticeResource::canCreate())->toBeFalse();
});
