<?php

use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\MergeSongs;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Filament\Resources\Songs\SongResource;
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

it('counts only songs ticked off as played, not every song on a finished jam', function (): void {
    $valerie = songCalled('Valerie');
    $rehab = songCalled('Rehab');
    $set = Set::factory()->for(Jam::factory()->finished())->played()->create();
    SetSong::factory()->for($set)->played()->create(['song_id' => $valerie->id, 'played_at' => '2026-11-14 21:30']);
    SetSong::factory()->for(Set::factory())->played()->create(['song_id' => $valerie->id, 'played_at' => '2026-10-03 22:00']);
    SetSong::factory()->for($set)->create(['song_id' => $rehab->id]);

    Livewire::test(ManageSongs::class)
        ->assertCanSeeTableRecords([$valerie, $rehab])
        ->assertTableColumnStateSet('played_count', 2, $valerie)
        ->assertTableColumnStateSet('played_count', 0, $rehab)
        ->assertTableColumnStateSet('last_played_at', '2026-11-14 21:30:00', $valerie)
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

it("won't fix a title into a song that's already in the songbook", function (): void {
    songCalled('Valerie', 'Amy Winehouse');
    $typo = songCalled('Valerei', 'Amy Winehouse');

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('edit')->table($typo), data: ['title' => 'Valerie', 'artist' => 'Amy Winehouse', 'is_standard' => false, 'usual_parts' => []])
        ->assertNotified('“Valerie” by Amy Winehouse is already in the songbook. An admin can merge the two.');

    expect($typo->fresh()->title)->toBe('Valerei');
});

it('adds a new song to the songbook, as a standard with its usual parts', function (): void {
    $bass = Part::query()->where('is_active', true)->first() ?? Part::factory()->create();

    Livewire::test(ManageSongs::class)
        ->callAction('create', data: ['title' => 'Valerie', 'artist' => 'Amy Winehouse', 'is_standard' => true, 'usual_parts' => [$bass->id]])
        ->assertHasNoFormErrors();

    $song = Song::query()->where('title', 'Valerie')->sole();
    expect($song->artist)->toBe('Amy Winehouse')
        ->and($song->is_standard)->toBeTrue()
        ->and($song->usualParts->pluck('id')->all())->toBe([$bass->id]);
});

it('won’t add a song that’s already in the songbook', function (): void {
    Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);

    Livewire::test(ManageSongs::class)
        ->callAction('create', data: ['title' => 'valerie', 'artist' => 'Amy Winehouse'])
        ->assertNotified('“Valerie” by Amy Winehouse is already in the songbook.');

    expect(Song::query()->count())->toBe(1);
});

it('deletes a song nobody has put on a set, and refuses one that has been', function (): void {
    $mistake = Song::factory()->create(['title' => 'Valerei']);
    $used = Song::factory()->create(['title' => 'Respect']);
    $setSong = SetSong::factory()->for(Set::factory()->for(Jam::factory()))->for($used)->create();
    $setSong->delete();

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('delete')->table($mistake))
        ->assertNotified('Deleted “Valerei”');

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('delete')->table($used))
        ->assertNotified('“Respect” is on a set. Merge “Respect” into another song instead.');

    expect(Song::query()->whereKey($mistake->id)->exists())->toBeFalse()
        ->and(Song::query()->whereKey($used->id)->exists())->toBeTrue();
});

it('lists songs suggested as standards, says who suggested them, and answers them', function (): void {
    $suggested = Song::factory()->create(['title' => 'Valerie']);
    $byBackstage = Song::factory()->create(['title' => 'Respect']);
    $quiet = Song::factory()->create(['title' => 'Superstition']);
    $sofie = User::factory()->create(['name' => 'Sofie Wren']);
    $sofie->person->update(['name' => 'Sofie Wren']);
    $suggested->standardSuggestions()->create(['person_id' => $sofie->person->id]);
    $byBackstage->standardSuggestions()->create(['person_id' => null, 'jam_count' => 4]);

    expect(SongResource::getNavigationBadge())->toBe('2');

    Livewire::test(ManageSongs::class)
        ->set('activeTab', 'suggested')
        ->assertCanSeeTableRecords([$suggested, $byBackstage])
        ->assertCanNotSeeTableRecords([$quiet])
        ->assertSee('Suggested by Sofie Wren')
        ->assertSee('Suggested by Backstage (played at 4 jams in the last year)')
        ->callAction(TestAction::make('notNow')->table($byBackstage))
        ->assertNotified('Not now for “Respect”');

    Livewire::test(ManageSongs::class)
        ->assertActionHidden(TestAction::make('notNow')->table($quiet))
        ->callAction(TestAction::make('toggleStandard')->table($suggested));

    expect($suggested->fresh()->is_standard)->toBeTrue()
        ->and($byBackstage->fresh()->is_standard)->toBeFalse()
        ->and(SongResource::getNavigationBadge())->toBeNull();
});
