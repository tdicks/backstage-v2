<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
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
    $tonight->forceFill(['on_stage_set_id' => $priyas->id])->save();

    $this->actingAs($user)->getJson(route('api.v1.sets.index'))
        ->assertOk()
        ->assertJsonCount(3, 'data')
        ->assertJsonPath('data.0.name', "Priya's set")
        ->assertJsonPath('data.0.when', 'tonight')
        ->assertJsonPath('data.0.role', 'plays')
        ->assertJsonPath('data.0.run_by', 'Priya')
        // Where a set stands, but not its place: that's for the host and admins (user decision 2027-01-01).
        ->assertJsonPath('data.0.place', ['state' => 'on_now', 'place' => null])
        ->assertJsonPath('data.0.songs.0.your_parts', ['Bass'])
        ->assertJsonPath('data.1.name', 'Funk hour')
        ->assertJsonPath('data.1.role', 'runs')
        ->assertJsonPath('data.1.place', ['state' => 'to_come', 'place' => null])
        ->assertJsonPath('data.1.songs.0.free_parts', ['Drums'])
        ->assertJsonPath('data.2.name', 'Heavy hour')
        ->assertJsonPath('data.2.when', 'coming_up')
        ->assertJsonPath('data.2.role', 'helps')
        ->assertJsonPath('meta.past_count', 0);

    $tonight->forceFill(['host_person_id' => $me->id])->save();
    $this->actingAs($user)->getJson(route('api.v1.sets.index'))
        ->assertJsonPath('data.0.place.place', 1)
        ->assertJsonPath('data.1.place.place', 2);
});

it('lists every set at an earlier jam under past, latest first, with how many songs were played', function (): void {
    $user = User::factory()->create();
    $older = Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => now()->subMonths(2)->toDateString()]))->create(['name' => 'Older', 'owner_person_id' => $user->person->id]);
    $newer = Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => now()->subWeek()->toDateString()]))->create(['name' => 'Newer']);
    SetSong::factory()->for($newer)->played()->create();
    SetSong::factory()->for($newer)->create();
    SetSong::factory()->for($older)->create();

    $this->actingAs($user)->getJson(route('api.v1.sets.index'))->assertJsonCount(0, 'data');

    $this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'past']))
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Newer')
        ->assertJsonPath('data.0.when', 'past')
        ->assertJsonPath('data.0.role', 'none')
        ->assertJsonPath('data.0.song_count', 2)
        ->assertJsonPath('data.0.played_count', 1)
        ->assertJsonPath('data.1.name', 'Older')
        ->assertJsonPath('meta.past_count', 2);
});

it('puts your planned sets after the ones on jams, and only yours', function (): void {
    $user = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]))->create(['name' => 'On a jam', 'owner_person_id' => $user->person->id]);
    Set::factory()->planned()->create(['name' => 'Mine planned', 'owner_person_id' => $user->person->id]);
    $putOn = Set::factory()->planned()->create(['name' => 'Priya planned, me on it', 'owner_person_id' => $priya->id, 'updated_at' => now()->subDay()]);
    setSongWith($putOn, 'Jolene', [['vocals', $user->person]]);
    Set::factory()->planned()->create(['name' => 'Priya planned', 'owner_person_id' => $priya->id]);
    Set::factory()->for(Jam::factory())->create(['owner_person_id' => $user->person->id])->delete();

    $this->actingAs($user)->getJson(route('api.v1.sets.index'))
        ->assertJsonCount(3, 'data')
        ->assertJsonPath('data.0.name', 'On a jam')
        ->assertJsonPath('data.1.name', 'Mine planned')
        ->assertJsonPath('data.1.when', 'planned')
        ->assertJsonPath('data.1.jam', null)
        ->assertJsonPath('data.2.name', 'Priya planned, me on it')
        ->assertJsonPath('data.2.role', 'plays')
        ->assertJsonPath('meta.planned_count', 2);

    $this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'planned']))
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Mine planned');
});

it('lists everyone\'s sets tonight and coming up, then your planned ones', function (): void {
    $user = User::factory()->create();
    Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]))->create(['name' => 'Not mine']);
    Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => now()->subWeek()->toDateString()]))->create(['name' => 'Last week']);
    Set::factory()->planned()->create(['name' => 'Mine planned', 'owner_person_id' => $user->person->id]);
    Set::factory()->planned()->create(['name' => 'Someone else planned']);

    $this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'everyone']))
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Not mine')
        ->assertJsonPath('data.0.role', 'none')
        ->assertJsonPath('data.1.name', 'Mine planned')
        ->assertJsonPath('meta.past_count', 1);
});

it('finds sets by name, song or who runs them', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    Set::factory()->for($jam)->create(['name' => 'Funk hour']);
    $priyas = Set::factory()->for($jam)->create(['name' => 'Late one', 'owner_person_id' => Person::factory()->create(['name' => 'Priya'])->id]);
    // A made-up artist could be called Funk, so it's pinned.
    setSongWith(Set::factory()->for($jam)->create(['name' => 'Covers']), 'Superstition', [['drums', null]])->song->update(['artist' => 'Stevie Wonder']);

    $names = fn (string $search) => collect($this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'everyone', 'search' => $search]))->json('data'))->pluck('name')->all();

    expect($names('FUNK'))->toBe(['Funk hour'])
        ->and($names('superst'))->toBe(['Covers'])
        ->and($names('priya'))->toBe(['Late one'])
        ->and($names('nothing like it'))->toBe([])
        ->and($names('wonder'))->toBe(['Covers']);

    // Each song says its artist, so a song found by its artist shows why (agreed 2026-12-24).
    $this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'everyone', 'search' => 'wonder']))
        ->assertJsonPath('data.0.songs.0.title', 'Superstition')
        ->assertJsonPath('data.0.songs.0.artist', 'Stevie Wonder');
});

it('needs you to be signed in', function (): void {
    $this->getJson(route('api.v1.sets.index'))->assertUnauthorized();
});

it('says what a set is about and whether it takes names, for its card', function (): void {
    $user = User::factory()->create();
    $open = Jam::factory()->create(['starts_on' => today()->addWeek()]);
    $closed = Jam::factory()->create(['starts_on' => today()->addWeeks(2), 'is_taking_names' => false]);
    Set::factory()->for($open)->create(['owner_person_id' => $user->person->id, 'name' => 'Open', 'description' => 'Loud riffs.']);
    Set::factory()->for($closed)->create(['owner_person_id' => $user->person->id, 'name' => 'Closed']);

    $this->actingAs($user)->getJson(route('api.v1.sets.index'))
        ->assertOk()
        ->assertJsonPath('data.0.name', 'Open')
        ->assertJsonPath('data.0.description', 'Loud riffs.')
        ->assertJsonPath('data.0.is_taking_names', true)
        ->assertJsonPath('data.1.name', 'Closed')
        ->assertJsonPath('data.1.description', null)
        ->assertJsonPath('data.1.is_taking_names', false);
});

it('gives each song the notes you can press, in the sheet order: yours to take off and the free ones you can sign up for (agreed 2026-12-30)', function (): void {
    $user = User::factory()->create();
    $me = $user->person;
    $priya = Person::factory()->create(['name' => 'Priya']);
    $open = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    $closed = Jam::factory()->notTakingNames()->create(['starts_on' => now()->addWeeks(2)->toDateString()]);
    $past = Jam::factory()->finished()->create(['starts_on' => now()->subWeek()->toDateString()]);
    $soul = Set::factory()->for($open)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->id]);
    $valerie = setSongWith($soul, 'Valerie', [['drums', null], ['bass', $me], ['vocals', $priya], ['keys', null]]);
    SlotAsk::factory()->for(Slot::query()->where('set_song_id', $valerie->id)->whereHas('part', fn ($part) => $part->where('key', 'keys'))->firstOrFail())->for($priya)->create();
    setSongWith(Set::factory()->for($closed)->create(['name' => 'Late shift', 'owner_person_id' => $priya->id]), 'Paranoid', [['drums', null], ['bass', $me]]);
    setSongWith(Set::factory()->for($past)->create(['name' => 'Old times', 'owner_person_id' => $priya->id]), 'Hey Ya!', [['bass', $me]]);
    $note = fn (string $part, bool $isYours, bool $canPress): array => ['part' => $part, 'is_yours' => $isYours, 'can_press' => $canPress];
    $notes = fn ($response, int $set): array => collect($response->json("data.{$set}.songs.0.notes"))->map(fn (array $each): array => collect($each)->only(['part', 'is_yours', 'can_press'])->all())->all();

    $coming = $this->actingAs($user)->getJson(route('api.v1.sets.index'))->assertOk();
    expect($coming->json('data.0.name'))->toBe('Soul corner')
        ->and($notes($coming, 0))->toBe([$note('Drums', false, true), $note('Bass', true, true)])
        ->and($coming->json('data.0.songs.0.notes.0'))->toHaveKeys(['slot_id', 'version', 'short_part'])
        ->and($coming->json('data.1.name'))->toBe('Late shift')
        ->and($notes($coming, 1))->toBe([$note('Bass', true, true)]);

    $before = $this->actingAs($user)->getJson(route('api.v1.sets.index', ['filter' => 'past']))->assertOk();
    expect($notes($before, 0))->toBe([$note('Bass', true, false)]);
});

it('says who is interested in a card’s free notes, and whether you can say so too, for the tray (user decision 2027-01-01)', function (): void {
    $user = User::factory()->create();
    $sam = Person::factory()->create(['name' => 'Sam']);
    $soul = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]))->create(['name' => 'Soul corner']);
    $valerie = setSongWith($soul, 'Valerie', [['drums', null], ['bass', $user->person]]);
    SlotInterest::factory()->for(Slot::query()->where('set_song_id', $valerie->id)->whereNull('person_id')->sole())->create(['person_id' => $sam->id]);

    $this->actingAs($user)->getJson(route('api.v1.sets.index'))
        ->assertOk()
        ->assertJsonPath('data.0.songs.0.notes.0.part', 'Drums')
        ->assertJsonPath('data.0.songs.0.notes.0.interested.*.name', ['Sam'])
        ->assertJsonPath('data.0.songs.0.notes.0.show_interest', true)
        ->assertJsonPath('data.0.songs.0.notes.1.show_interest', false);
});
