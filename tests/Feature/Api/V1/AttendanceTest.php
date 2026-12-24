<?php

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\User;

it('answers "Are you going?" and changes the answer', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create();

    $this->actingAs($user)->putJson(route('api.v1.jams.attendance.update', $jam), ['status' => 'coming'])
        ->assertOk()
        ->assertExactJson(['data' => ['status' => 'coming', 'arriving_at' => null]]);
    $this->actingAs($user)->putJson(route('api.v1.jams.attendance.update', $jam), ['status' => 'not_coming'])
        ->assertOk();

    expect(Attendance::query()->sole())
        ->person_id->toBe($user->person->id)
        ->status->toBe(AttendanceStatus::NotComing);
});

it('says roughly when you\'ll arrive, keeps it while you\'re going, and forgets it on not going', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create();
    $answer = fn (array $body) => $this->actingAs($user)->putJson(route('api.v1.jams.attendance.update', $jam), $body);

    // Agreed 2026-12-24: optional, as part of the same answer.
    $answer(['status' => 'coming', 'arriving_at' => '21:00'])->assertOk()->assertJsonPath('data.arriving_at', '21:00');
    $answer(['status' => 'coming'])->assertOk()->assertJsonPath('data.arriving_at', '21:00');
    $this->actingAs($user)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.your_arriving_at', '21:00');
    $answer(['status' => 'coming', 'arriving_at' => null])->assertOk()->assertJsonPath('data.arriving_at', null);
    $answer(['status' => 'coming', 'arriving_at' => '21:30'])->assertOk();
    $answer(['status' => 'not_coming'])->assertOk()->assertJsonPath('data.arriving_at', null);
    $answer(['status' => 'coming', 'arriving_at' => '9pm'])->assertUnprocessable()->assertJsonValidationErrors('arriving_at');
});

it('keeps a check-in when the answer changes', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->inSession()->create();
    Attendance::factory()->for($jam)->for($user->person)->checkedIn()->create();

    $this->actingAs($user)->putJson(route('api.v1.jams.attendance.update', $jam), ['status' => 'not_coming'])->assertOk();

    expect(Attendance::query()->sole()->checked_in_at)->not->toBeNull();
});

it('refuses once the jam has finished', function (): void {
    $this->actingAs(User::factory()->create())
        ->putJson(route('api.v1.jams.attendance.update', Jam::factory()->finished()->create()), ['status' => 'coming'])
        ->assertForbidden()
        ->assertJsonPath('message', 'This jam has finished.');
});

it('only takes coming or not coming', function (): void {
    $this->actingAs(User::factory()->create())
        ->putJson(route('api.v1.jams.attendance.update', Jam::factory()->create()), ['status' => 'maybe'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('status');
});
