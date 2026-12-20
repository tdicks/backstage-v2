<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

/** A set song with a slot per part: `null` for free, or who's on it. */
function setSongWith(Set $set, string $title, array $parts, int $position = 1): SetSong
{
    $setSong = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => $title])->id, 'position' => $position]);

    foreach (array_values($parts) as $index => [$part, $person]) {
        Slot::factory()->for($setSong)->forPart($part)->create(['person_id' => $person?->id, 'position' => $index + 1]);
    }

    return $setSong;
}

it('lists sets you run, help with and play in, tonight first, with what is free and what you are on', function (): void {
    $user = User::factory()->create();
    $me = $user->person;
    $priya = Person::factory()->create(['name' => 'Priya']);
    $tonight = Jam::factory()->inSession()->create(['name' => 'Friday jam']);
    $next = Jam::factory()->create(['name' => 'January jam', 'starts_on' => now()->addWeeks(3)->toDateString()]);
    $funk = Set::factory()->for($tonight)->create(['name' => 'Funk hour', 'owner_person_id' => $me->id, 'position' => 2]);
    setSongWith($funk, 'Superstition', [['vocals', $me], ['drums', null]]);
    $priyas = Set::factory()->for($tonight)->create(['name' => "Priya's set", 'owner_person_id' => $priya->id, 'position' => 1]);
    setSongWith($priyas, 'Valerie', [['vocals', $priya], ['bass', $me]]);
    $heavy = Set::factory()->for($next)->create(['name' => 'Heavy hour', 'owner_person_id' => $priya->id]);
    $heavy->collaborators()->attach($me);
    setSongWith($heavy, 'Paranoid', [['drums', null]]);
    Set::factory()->for($next)->create(['name' => 'Not mine', 'owner_person_id' => $priya->id]);

    $this->actingAs($user)->getJson(route('api.v1.my-sets'))
        ->assertOk()
        ->assertJsonCount(3, 'data')
        ->assertJsonPath('data.0.name', "Priya's set")
        ->assertJsonPath('data.0.when', 'tonight')
        ->assertJsonPath('data.0.role', 'plays')
        ->assertJsonPath('data.0.run_by', 'Priya')
        ->assertJsonPath('data.0.place', ['state' => 'on_now', 'place' => 1])
        ->assertJsonPath('data.0.songs.0.your_parts', ['Bass'])
        ->assertJsonPath('data.1.name', 'Funk hour')
        ->assertJsonPath('data.1.role', 'runs')
        ->assertJsonPath('data.1.place.place', 2)
        ->assertJsonPath('data.1.songs.0.free_parts', ['Drums'])
        ->assertJsonPath('data.2.name', 'Heavy hour')
        ->assertJsonPath('data.2.when', 'coming_up')
        ->assertJsonPath('data.2.role', 'helps')
        ->assertJsonPath('meta.past_count', 0);
});

it('puts finished jams under past, latest first, with how many songs were played', function (): void {
    $user = User::factory()->create();
    $older = Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => now()->subMonths(2)->toDateString()]))->create(['name' => 'Older', 'owner_person_id' => $user->person->id]);
    $newer = Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => now()->subWeek()->toDateString()]))->create(['name' => 'Newer', 'owner_person_id' => $user->person->id]);
    SetSong::factory()->for($newer)->played()->create();
    SetSong::factory()->for($newer)->create();
    SetSong::factory()->for($older)->create();

    $this->actingAs($user)->getJson(route('api.v1.my-sets'))
        ->assertJsonPath('data.0.name', 'Newer')
        ->assertJsonPath('data.0.when', 'past')
        ->assertJsonPath('data.0.song_count', 2)
        ->assertJsonPath('data.0.played_count', 1)
        ->assertJsonPath('data.1.name', 'Older')
        ->assertJsonPath('meta.past_count', 2);
});

it('leaves out planned sets with no jam yet, and sets you only rubbed out', function (): void {
    $user = User::factory()->create();
    Set::factory()->planned()->create(['owner_person_id' => $user->person->id]);
    Set::factory()->for(Jam::factory())->create(['owner_person_id' => $user->person->id])->delete();

    $this->actingAs($user)->getJson(route('api.v1.my-sets'))->assertJsonCount(0, 'data');
});

it('needs you to be signed in', function (): void {
    $this->getJson(route('api.v1.my-sets'))->assertUnauthorized();
});
