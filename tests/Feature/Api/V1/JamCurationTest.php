<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use App\Models\Venue;

describe('adding a jam', function (): void {
    it('adds a jam from a date alone, named after the weekday and hosted by the admin', function (): void {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->postJson(route('api.v1.jams.store'), ['starts_on' => '2027-01-15'])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Friday jam')
            ->assertJsonPath('data.starts_on', '2027-01-15')
            ->assertJsonPath('data.start_time', null)
            ->assertJsonPath('data.venue', null)
            ->assertJsonPath('data.host.kind', 'you')
            ->assertJsonPath('data.status', 'upcoming')
            ->assertJsonPath('data.is_taking_names', true)
            ->assertJsonPath('data.abilities', ['set_attendance' => true, 'check_in' => false, 'check_in_others' => false, 'write_in_guest' => false, 'update' => true, 'delete' => true, 'start_set' => true, 'start_jam' => false, 'finish_jam' => false, 'reopen_jam' => false, 'move_on' => false, 'arrange' => false, 'plan' => true, 'aim' => true]);

        expect(Jam::query()->sole())->host_person_id->toBe($admin->person->id);
    });

    it('takes a name, start time, venue and description too', function (): void {
        $venue = Venue::factory()->create(['name' => 'The Crown', 'address' => '12 High St, Kingston']);

        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.jams.store'), [
            'starts_on' => '2027-01-15',
            'start_time' => '19:30',
            'end_time' => '23:30',
            'name' => 'New year jam',
            'venue_id' => $venue->id,
            'description' => 'Bring a stand.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'New year jam')
            ->assertJsonPath('data.start_time', '19:30')
            ->assertJsonPath('data.end_time', '23:30')
            ->assertJsonPath('data.venue', [
                'id' => $venue->id,
                'name' => 'The Crown',
                'address' => '12 High St, Kingston',
                'map_url' => 'https://www.google.com/maps/search/?api=1&query=The%20Crown%2C%2012%20High%20St%2C%20Kingston',
            ])
            ->assertJsonPath('data.description', 'Bring a stand.');
    });

    it('refuses anyone who is not an admin', function (): void {
        $this->actingAs(User::factory()->create())->postJson(route('api.v1.jams.store'), ['starts_on' => '2027-01-15'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only admins add jams.');

        expect(Jam::query()->count())->toBe(0);
    });

    it('needs a date', function (): void {
        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.jams.store'), ['start_time' => '8pm', 'end_time' => 'midnight'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['starts_on', 'start_time', 'end_time']);
    });

    it('tells the jams list who may add a jam', function (bool $isAdmin): void {
        $user = User::factory()->state(['is_admin' => $isAdmin])->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.index'))
            ->assertOk()
            ->assertJsonPath('abilities.add_jam', $isAdmin);
    })->with(['admin' => true, 'member' => false]);

    it('shows the start time and venue in the jams list', function (): void {
        Jam::factory()->atVenue(Venue::factory()->create(['name' => 'The Crown']))->create();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.start_time', '20:00')
            ->assertJsonPath('data.0.venue_name', 'The Crown');
    });
});

describe('changing a jam', function (): void {
    it('changes one line at a time and bumps the version', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $venue = Venue::factory()->create();

        $this->actingAs(User::factory()->admin()->create())
            ->patchJson(route('api.v1.jams.update', $jam), ['version' => 1, 'venue_id' => $venue->id, 'start_time' => '20:30', 'end_time' => '00:00'])
            ->assertOk()
            ->assertJsonPath('data.version', 2)
            ->assertJsonPath('data.name', 'Friday jam')
            ->assertJsonPath('data.start_time', '20:30')
            // Agreed 2026-12-24: a jam has an end time; earlier than the start is the next morning.
            ->assertJsonPath('data.end_time', '00:00')
            ->assertJsonPath('data.venue.id', $venue->id);
    });

    it('can stop taking names, clear the venue and hand the jam to another host', function (): void {
        $jam = Jam::factory()->atVenue()->create();
        $lee = Person::factory()->account()->create(['name' => 'Lee']);

        $this->actingAs(User::factory()->admin()->create())
            ->patchJson(route('api.v1.jams.update', $jam), ['version' => 1, 'is_taking_names' => false, 'venue_id' => null, 'host_person_id' => $lee->id])
            ->assertOk()
            ->assertJsonPath('data.is_taking_names', false)
            ->assertJsonPath('data.venue', null)
            ->assertJsonPath('data.host.name', 'Lee');
    });

    it("won't make a guest the host", function (): void {
        $this->actingAs(User::factory()->admin()->create())
            ->patchJson(route('api.v1.jams.update', Jam::factory()->create()), ['version' => 1, 'host_person_id' => Person::factory()->guest()->create()->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('host_person_id');
    });

    it('answers 409 with the jam as it is now when someone else changed it first', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $jam->update(['name' => 'Fri jam']);

        $this->actingAs(User::factory()->admin()->create())
            ->patchJson(route('api.v1.jams.update', $jam), ['version' => 1, 'name' => 'Friday night jam'])
            ->assertConflict()
            ->assertJsonPath('message', 'Someone else changed this jam. Have another look.')
            ->assertJsonPath('data.name', 'Fri jam')
            ->assertJsonPath('data.version', 2);
    });

    it('refuses anyone who is not an admin, even the host', function (): void {
        $host = User::factory()->create();
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $jam->forceFill(['host_person_id' => $host->person->id])->save();

        $this->actingAs($host)->patchJson(route('api.v1.jams.update', $jam), ['version' => $jam->version, 'name' => 'Mine'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only admins change jams.');

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities', ['set_attendance' => true, 'check_in' => false, 'check_in_others' => false, 'write_in_guest' => false, 'update' => false, 'delete' => false, 'start_set' => true, 'start_jam' => false, 'finish_jam' => false, 'reopen_jam' => false, 'move_on' => false, 'arrange' => false, 'plan' => true, 'aim' => true]);
    });
});

describe('deleting a jam', function (): void {
    it('deletes the jam and its sets once its name is typed', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $set = Set::factory()->for($jam)->create();
        $otherSet = Set::factory()->create();

        $this->actingAs(User::factory()->admin()->create())
            ->deleteJson(route('api.v1.jams.destroy', ['jam' => $jam, 'name' => ' friday JAM ']))
            ->assertNoContent();

        expect($jam->fresh()->trashed())->toBeTrue()
            ->and($set->fresh()->trashed())->toBeTrue()
            ->and($otherSet->fresh()->trashed())->toBeFalse();
    });

    it("won't delete without the jam's name", function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);

        $this->actingAs(User::factory()->admin()->create())
            ->deleteJson(route('api.v1.jams.destroy', ['jam' => $jam, 'name' => 'Saturday jam']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name' => "Type the jam's name to delete this jam."]);

        expect($jam->fresh()->trashed())->toBeFalse();
    });

    it('refuses anyone who is not an admin', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);

        $this->actingAs(User::factory()->create())
            ->deleteJson(route('api.v1.jams.destroy', ['jam' => $jam, 'name' => 'Friday jam']))
            ->assertForbidden()
            ->assertJsonPath('message', 'Only admins delete jams.');
    });
});
