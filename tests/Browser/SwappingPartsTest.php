<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\DB;

it('swaps you to a part that clashes with yours, freeing exactly the clashing ones', function (): void {
    $drums = Part::query()->where('key', 'drums')->valueOrFail('id');

    foreach (['lead_guitar', 'keys'] as $key) {
        DB::table('part_conflicts')->insert(['part_id' => $drums, 'conflicting_part_id' => Part::query()->where('key', $key)->valueOrFail('id')]);
    }

    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $song = SetSong::factory()->for(Set::factory()->for($jam)->create(['name' => "Priya's set"]))
        ->create(['song_id' => Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder'])->id]);
    $sam = User::factory()->create();
    $slots = collect(['lead_guitar', 'keys', 'drums', 'vocals'])->mapWithKeys(fn (string $key, int $index): array => [
        $key => Slot::factory()->for($song)->forPart($key)->create(['person_id' => $key === 'drums' ? null : $sam->person->id, 'position' => $index + 1]),
    ]);
    $this->actingAs($sam);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button[aria-label="Swap to drums on Superstition"]')
        ->assertSee('Taking drums will free up those parts for someone else.')
        ->assertSee('You\'d keep vocals.')
        ->screenshot(filename: 'swap-to-drums')
        ->click('button:text-is("Swap to drums")')
        ->assertSee('You\'re on drums · lead guitar and keys are free')
        ->assertNoJavaScriptErrors();

    expect($slots['drums']->fresh()->person_id)->toBe($sam->person->id)
        ->and($slots['lead_guitar']->fresh()->person_id)->toBeNull()
        ->and($slots['keys']->fresh()->person_id)->toBeNull()
        ->and($slots['vocals']->fresh()->person_id)->toBe($sam->person->id);
});
