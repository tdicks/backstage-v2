<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;

/** A member with what they play. */
function player(string $name, array $parts = []): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);
    $user->person->parts()->attach(Part::query()->whereIn('key', $parts)->pluck('id'));

    return $user;
}

it('lists everyone in People A–Z with what they play, leaving out hidden, waiting and guest people (agreed 2026-12-26)', function (): void {
    $sam = player('Sam Okafor', ['bass', 'vocals']);
    $priya = player('Priya Shah', ['vocals', 'keys']);
    $priya->person->forceFill(['bio' => 'Soul and funk.'])->save();
    player('Lee Morgan');
    player('Hidden Hal', ['drums'])->person->forceFill(['show_in_people' => false])->save();
    User::factory()->unverified()->create()->person->update(['name' => 'Waiting Wyn']);
    Person::factory()->create(['name' => 'Guest Gil']);

    $this->actingAs($sam)->getJson(route('api.v1.people.directory'))
        ->assertOk()
        ->assertJsonPath('data.*.name', ['Lee Morgan', 'Priya Shah', 'Sam Okafor'])
        ->assertJsonPath('data.1.parts', ['Vocals', 'Keys'])
        ->assertJsonPath('data.1.bio', 'Soul and funk.')
        ->assertJsonPath('data.2.is_you', true);
});

it('shows a person\'s card: what they play, their few words, sets coming up and sets so far', function (): void {
    $sam = player('Sam Okafor');
    $priya = player('Priya Shah', ['vocals', 'keys']);
    $priya->person->forceFill(['bio' => 'Soul and funk.', 'show_in_people' => false])->save();

    $friday = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $soul = Set::factory()->for($friday)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->person->id, 'position' => 1]);
    $heavy = Set::factory()->for($friday)->create(['name' => 'Heavy hour', 'position' => 2]);
    foreach ([$soul, $soul, $heavy] as $set) {
        Slot::factory()->for(SetSong::factory()->for($set))->forPart($set->is($soul) ? 'vocals' : 'keys')->create(['person_id' => $priya->person->id]);
    }
    Set::factory()->planned()->create(['name' => 'Private plan', 'owner_person_id' => $priya->person->id]);
    $past = Jam::factory()->finished()->create(['starts_on' => today()->subMonth()]);
    Set::factory()->for($past)->count(2)->create(['owner_person_id' => $priya->person->id]);

    $this->actingAs($sam)->getJson(route('api.v1.people.show', $priya->person))
        ->assertOk()
        ->assertJsonPath('data.name', 'Priya Shah')
        ->assertJsonPath('data.is_you', false)
        ->assertJsonPath('data.parts', ['Vocals', 'Keys'])
        ->assertJsonPath('data.bio', 'Soul and funk.')
        ->assertJsonPath('data.photo_url', null)
        ->assertJsonPath('data.sets.*.name', ['Soul corner', 'Heavy hour'])
        ->assertJsonPath('data.sets.0.role', 'runs')
        ->assertJsonPath('data.sets.0.parts', [['part' => 'Vocals', 'songs' => 2]])
        ->assertJsonPath('data.sets.1.role', 'plays')
        ->assertJsonPath('data.sets_played', 2);
});

it('opens guests\' cards but not former members\'', function (): void {
    $sam = player('Sam Okafor');
    $guest = Person::factory()->create(['name' => 'Guest Gil']);
    $gone = player('Gone Gwen');
    $gone->person->forceFill(['anonymised_at' => now()])->save();

    $this->actingAs($sam)->getJson(route('api.v1.people.show', $guest))->assertOk()->assertJsonPath('data.is_guest', true);
    $this->actingAs($sam)->getJson(route('api.v1.people.show', $gone->person))->assertNotFound();
});

it('is only for people signed in', function (): void {
    $this->getJson(route('api.v1.people.directory'))->assertUnauthorized();
    $this->getJson(route('api.v1.people.show', Person::factory()->create()))->assertUnauthorized();
});

it('puts photos on the sheet in place of initials, but never a former member\'s (agreed 2026-12-26)', function (): void {
    $sam = player('Sam Okafor');
    $priya = player('Priya Shah');
    $priya->person->forceFill(['photo_path' => "photos/{$priya->person->id}/abc.webp"])->save();
    $jam = Jam::factory()->create(['starts_on' => today()->addDays(2)]);
    Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id]);

    $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))
        ->assertOk()
        ->assertJsonPath('data.sets.0.owner.photo_url', "/api/v1/people/{$priya->person->id}/photo?v=abc");

    $priya->person->forceFill(['anonymised_at' => now()])->save();
    $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.0.owner.photo_url', null);
});
