<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;

it('gives a jam as a calendar file with its time, venue and a link back', function (): void {
    config(['app.jam_timezone' => 'Europe/London', 'app.url' => 'https://backstage.test']);
    $venue = Venue::factory()->create(['name' => 'The Crown', 'address' => '12 High Street, Leeds']);
    $jam = Jam::factory()->atVenue($venue)->create(['name' => 'Friday jam', 'starts_on' => '2027-01-08', 'start_time' => '20:00', 'description' => 'Bring sticks; backline, too']);
    Attendance::factory()->for($jam)->create();

    $response = $this->actingAs(User::factory()->create())->get(route('api.v1.jams.calendar', $jam))
        ->assertOk()
        ->assertHeader('Content-Type', 'text/calendar; charset=utf-8')
        ->assertHeader('Content-Disposition', 'attachment; filename="friday-jam.ics"');

    $ics = str_replace("\r\n ", '', $response->getContent());

    expect($ics)
        ->toContain("DTSTART:20270108T200000Z\r\n")
        ->toContain("DTEND:20270108T230000Z\r\n")
        ->toContain("SUMMARY:Friday jam\r\n")
        ->toContain("LOCATION:The Crown\\, 12 High Street\\, Leeds\r\n")
        ->toContain('DESCRIPTION:Bring sticks\\; backline\\, too\\n\\nhttps://backstage.test/jams/'.$jam->id)
        ->toContain("UID:jam-{$jam->id}@backstage.test\r\n");
});

it('ends the calendar entry at the jam\'s end time, the next morning when that\'s after midnight', function (): void {
    config(['app.jam_timezone' => 'Europe/London']);
    $late = Jam::factory()->create(['starts_on' => '2027-01-08', 'start_time' => '20:00', 'end_time' => '00:30']);
    $early = Jam::factory()->create(['starts_on' => '2027-01-08', 'start_time' => '19:00', 'end_time' => '22:00']);
    $ics = fn (Jam $jam): string => $this->actingAs(User::factory()->create())->get(route('api.v1.jams.calendar', $jam))->getContent();

    expect($ics($late))->toContain("DTEND:20270109T003000Z\r\n")
        ->and($ics($early))->toContain("DTEND:20270108T220000Z\r\n");
});

it('makes a jam with no start time an all-day entry', function (): void {
    $jam = Jam::factory()->create(['starts_on' => '2027-01-08', 'start_time' => null]);

    $ics = $this->actingAs(User::factory()->create())->get(route('api.v1.jams.calendar', $jam))->assertOk()->getContent();

    expect($ics)->toContain("DTSTART;VALUE=DATE:20270108\r\n")->toContain("DTEND;VALUE=DATE:20270109\r\n");
});

it('keeps every line of the file short, as calendars expect', function (): void {
    $jam = Jam::factory()->create(['description' => str_repeat('A long description. ', 20)]);

    $ics = $this->actingAs(User::factory()->create())->get(route('api.v1.jams.calendar', $jam))->assertOk()->getContent();

    foreach (explode("\r\n", $ics) as $line) {
        expect(strlen($line))->toBeLessThanOrEqual(75);
    }
});

it('needs a login', function (): void {
    $this->getJson(route('api.v1.jams.calendar', Jam::factory()->create()))->assertUnauthorized();
});
