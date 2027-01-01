<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\Song;
use App\Models\User;

function partsMember(string $name, array $plays = []): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);
    $user->person->parts()->sync(Part::query()->whereIn('key', $plays)->pluck('id'));

    return $user;
}

function partsSong(Set $set, string $title, int $position = 1): SetSong
{
    return SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $position]);
}

it('lists open parts of any part by set, soonest jam first, then sets looking for performers, leaving out songs you are on (agreed 2026-12-28)', function (): void {
    $jo = partsMember('Jo', ['keys']);
    $soon = Jam::factory()->create(['starts_on' => now()->addDay()->toDateString(), 'start_time' => '14:00']);
    $later = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    $skipping = Jam::factory()->create(['starts_on' => now()->addDays(2)->toDateString()]);
    Attendance::factory()->for($skipping)->for($jo->person)->notComing()->create();

    $heavy = Set::factory()->for($later)->create(['name' => 'Heavy hour']);
    Slot::factory()->for(partsSong($heavy, 'Rehab'))->forPart('vocals')->free()->create();
    $priya = Set::factory()->for($soon)->create(['name' => "Priya's set", 'position' => 1]);
    $superstition = partsSong($priya, 'Superstition');
    $keys = Slot::factory()->for($superstition)->forPart('keys')->free()->create(['position' => 2]);
    $drums = Slot::factory()->for($superstition)->forPart('drums')->free()->create(['position' => 1]);
    $sam = partsMember('Sam');
    Slot::factory()->for($superstition)->forPart('bass')->takenBy($sam->person)->create(['position' => 3]);
    $motown = Set::factory()->planned()->create(['name' => 'Motown medley', 'is_looking_for_performers' => true]);
    Slot::factory()->for(partsSong($motown, 'My Girl'))->forPart('keys')->free()->create();
    Slot::factory()->for(partsSong(Set::factory()->planned()->create(), 'Private'))->forPart('keys')->free()->create();
    Slot::factory()->for(partsSong(Set::factory()->for($skipping)->create(), 'Not going'))->forPart('keys')->free()->create();
    Slot::factory()->for(partsSong(Set::factory()->for($soon)->notTakingNames()->create(), 'Closed'))->forPart('keys')->free()->create();

    $alreadyOn = partsSong($priya, 'Valerie', 2);
    Slot::factory()->for($alreadyOn)->forPart('vocals')->takenBy($jo->person)->create();
    Slot::factory()->for($alreadyOn)->forPart('keys')->free()->create();

    $response = $this->actingAs($jo)->getJson(route('api.v1.open-parts'))->assertOk();

    $response
        ->assertJsonPath('data.sets.*.name', ["Priya's set", 'Heavy hour', 'Motown medley'])
        ->assertJsonPath('data.sets.0.jam.day_word', 'today')
        ->assertJsonPath('data.sets.2.jam', null)
        ->assertJsonPath('data.sets.0.songs.*.title', ['Superstition'])
        ->assertJsonPath('data.sets.0.songs.0.open.*.slot_id', [$drums->id, $keys->id])
        ->assertJsonPath('data.sets.0.songs.0.open.1.part', 'Keys');

    expect(collect($response->json('data.sets.0.people'))->pluck('name')->all())->toContain('Sam')
        ->and(collect($response->json('data.sets.0.people'))->pluck('kind')->all())->not->toContain('you')
        ->and($response->json('data.parts'))->toBe([
            ['id' => Part::query()->where('key', 'keys')->value('id'), 'name' => 'Keys', 'open' => 2, 'is_yours' => true],
            ['id' => Part::query()->where('key', 'vocals')->value('id'), 'name' => 'Vocals', 'open' => 1, 'is_yours' => false],
            ['id' => Part::query()->where('key', 'drums')->value('id'), 'name' => 'Drums', 'open' => 1, 'is_yours' => false],
        ]);
});

it('says who is interested in each open part, and whether you can say so too (user decision 2027-01-01)', function (): void {
    $jo = partsMember('Jo');
    $sam = partsMember('Sam');
    $set = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]))->create();
    $keys = Slot::factory()->for(partsSong($set, 'Valerie'))->forPart('keys')->free()->create();
    SlotInterest::factory()->for($keys)->create(['person_id' => $sam->person->id]);

    $this->actingAs($jo)->getJson(route('api.v1.open-parts'))
        ->assertOk()
        ->assertJsonPath('data.sets.0.songs.0.open.0.interested.*.name', ['Sam'])
        ->assertJsonPath('data.sets.0.songs.0.open.0.show_interest', true);
});

it('is for people with an account', function (): void {
    $this->getJson(route('api.v1.open-parts'))->assertUnauthorized();
});
