<?php

use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\MergeSongs;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

function songCalled(string $title, string $artist = 'Amy Winehouse', array $attributes = []): Song
{
    return Song::factory()->create(['title' => $title, 'artist' => $artist, ...$attributes]);
}

it('merges duplicates, moving sets, "I can play this", standard, Deezer link and v1 history to the one kept', function (): void {
    $kept = songCalled('Valerie');
    $live = songCalled('Valerie (Live)', attributes: ['is_standard' => true, 'source' => 'deezer', 'source_id' => '123', 'duration_seconds' => 219]);
    $setSong = SetSong::factory()->for(Set::factory())->create(['song_id' => $live->id]);
    $person = User::factory()->create()->person;
    $vocals = Part::query()->where('key', 'vocals')->sole();
    Capability::factory()->create(['person_id' => $person->id, 'song_id' => $kept->id, 'part_id' => $vocals->id]);
    Capability::factory()->create(['person_id' => $person->id, 'song_id' => $live->id, 'part_id' => $vocals->id]);
    $live->usualParts()->attach($vocals, ['position' => 1]);
    DB::table('legacy_imports')->insert(['legacy_table' => 'songs', 'legacy_id' => 9, 'model_type' => $live->getMorphClass(), 'model_id' => $live->id]);

    app(MergeSongs::class)->handle($kept, collect([$kept, $live]));

    $kept->refresh();
    expect($setSong->fresh()->song_id)->toBe($kept->id)
        ->and(Capability::query()->where('person_id', $person->id)->pluck('song_id')->all())->toBe([$kept->id])
        ->and($kept->usualParts()->pluck('name')->all())->toBe(['Vocals'])
        ->and($kept->is_standard)->toBeTrue()
        ->and($kept->source)->toBe('deezer')
        ->and($kept->source_id)->toBe('123')
        ->and(DB::table('legacy_imports')->where('legacy_id', 9)->value('model_id'))->toBe($kept->id)
        ->and(Song::query()->whereKey($live->id)->exists())->toBeFalse();
});

it('keeps the kept song’s own usual parts', function (): void {
    $kept = songCalled('Valerie');
    $other = songCalled('Valerie (Live)');
    $kept->usualParts()->attach(Part::query()->where('key', 'bass')->sole(), ['position' => 1]);
    $other->usualParts()->attach(Part::query()->where('key', 'drums')->sole(), ['position' => 1]);

    app(MergeSongs::class)->handle($kept, collect([$other]));

    expect($kept->usualParts()->pluck('name')->all())->toBe(['Bass']);
});

it('lets only admins choose the standards', function (): void {
    app(MarkStandard::class)->handle(User::factory()->create(), songCalled('Valerie'), true);
})->throws(AuthorizationException::class);

it('lists songs with how often and when they were played', function (): void {
    $valerie = songCalled('Valerie');
    $rehab = songCalled('Rehab');
    $jam = Jam::factory()->finished()->create(['starts_on' => '2026-11-14']);
    SetSong::factory()->count(2)->for(Set::factory()->for($jam))->create(['song_id' => $valerie->id]);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()))->create(['song_id' => $rehab->id]);

    Livewire::test(ManageSongs::class)
        ->assertCanSeeTableRecords([$valerie, $rehab])
        ->assertTableColumnStateSet('played_count', 2, $valerie)
        ->assertTableColumnStateSet('played_count', 0, $rehab)
        ->set('activeTab', 'never_played')
        ->assertCanSeeTableRecords([$rehab])
        ->assertCanNotSeeTableRecords([$valerie]);
});

it('shows possible duplicates under their own tab', function (): void {
    $valerie = songCalled('Valerie');
    $live = songCalled('Valerie (Live)');
    $rehab = songCalled('Rehab');

    Livewire::test(ManageSongs::class)
        ->set('activeTab', 'duplicates')
        ->assertCanSeeTableRecords([$valerie, $live])
        ->assertCanNotSeeTableRecords([$rehab]);
});

it('merges a song into another from its row', function (): void {
    $valerie = songCalled('Valerie');
    $typo = songCalled('Valery');

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('mergeInto')->table($typo), data: ['kept_song_id' => $valerie->id])
        ->assertHasNoFormErrors();

    expect(Song::query()->whereKey($typo->id)->exists())->toBeFalse();
});

it('merges selected songs into the one chosen', function (): void {
    $valerie = songCalled('Valerie');
    $live = songCalled('Valerie (Live)');

    Livewire::test(ManageSongs::class)
        ->selectTableRecords([$valerie, $live])
        ->callAction(TestAction::make('merge')->table()->bulk(), data: ['kept_song_id' => $live->id])
        ->assertHasNoFormErrors();

    expect(Song::query()->pluck('title')->all())->toBe(['Valerie (Live)']);
});

it('marks songs as standards and back', function (): void {
    $valerie = songCalled('Valerie');
    $rehab = songCalled('Rehab', attributes: ['is_standard' => true]);

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('toggleStandard')->table($valerie))
        ->callAction(TestAction::make('toggleStandard')->table($rehab));

    expect($valerie->fresh()->is_standard)->toBeTrue()
        ->and($rehab->fresh()->is_standard)->toBeFalse();

    Livewire::test(ManageSongs::class)
        ->selectTableRecords([$valerie, $rehab])
        ->callAction(TestAction::make('markStandard')->table()->bulk());

    expect(Song::query()->where('is_standard', true)->count())->toBe(2);
});

it('fixes a title and sets the usual parts in order', function (): void {
    $song = songCalled('valerie', 'amy winehouse');
    $drums = Part::query()->where('key', 'drums')->sole();
    $vocals = Part::query()->where('key', 'vocals')->sole();

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('edit')->table($song), data: [
            'title' => 'Valerie',
            'artist' => 'Amy Winehouse',
            'is_standard' => true,
            'usual_parts' => [$vocals->id, $drums->id],
        ])
        ->assertHasNoFormErrors();

    $song->refresh();
    expect($song->title)->toBe('Valerie')
        ->and($song->is_standard)->toBeTrue()
        ->and($song->usualParts()->orderBy('song_parts.position')->pluck('name')->all())->toBe(['Vocals', 'Drums']);
});
