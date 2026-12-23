<?php

use App\Models\Set;
use App\Models\User;

it('hands a set to a collaborator from Run by, and takes it back on Undo', function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo Bloggs']);
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id, 'name' => 'Soul corner']);
    $set->collaborators()->attach($jo->person->id);
    $this->actingAs($sam);

    $page = visit("/sets/{$set->id}")
        ->on()->mobile()
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Run by")')
        ->click('button:text-is("Hand over to…")')
        ->click('button:has-text("· collaborator")')
        ->assertSee('You stay on as a collaborator.')
        ->screenshot(filename: 'handing-over-a-set')
        ->click('button:text-is("Hand over")')
        ->assertSee('Jo Bloggs runs Soul corner now')
        ->assertSee('Jo Bloggs and you')
        ->assertSee('Stop collaborating');

    expect($set->fresh()->owner_person_id)->toBe($jo->person->id)
        ->and($set->fresh()->collaborators->pluck('id')->all())->toBe([$sam->person->id]);

    $page->click('button:text-is("Undo"):visible')
        ->assertSee('you and Jo Bloggs')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->owner_person_id)->toBe($sam->person->id)
        ->and($set->fresh()->collaborators->pluck('id')->all())->toBe([$jo->person->id]);
});
