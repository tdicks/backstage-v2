<?php

use App\Actions\Parts\MergeParts;
use App\Actions\Parts\UpdatePart;
use App\Actions\Sets\AddSong;
use App\Actions\Sets\Parts;
use App\Filament\Resources\Parts\Pages\ManageParts;
use App\Models\Capability;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Illuminate\Validation\ValidationException;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

function namedPart(string $name): Part
{
    return Part::query()->where('name', $name)->sole();
}

it('merges near-duplicates, moving players, slots, usual parts and clashes to the one kept', function (): void {
    $sax = Part::factory()->create(['name' => 'Sax']);
    $saxophone = Part::factory()->create(['name' => 'Saxophone']);
    $both = User::factory()->create()->person;
    $onlyLong = User::factory()->create()->person;
    $both->parts()->attach([$sax->id, $saxophone->id]);
    $onlyLong->parts()->attach($saxophone);
    $song = Song::factory()->create();
    $song->usualParts()->attach([$sax->id => ['position' => 1], $saxophone->id => ['position' => 2]]);
    $slot = Slot::factory()->for(SetSong::factory()->for(Set::factory()))->create(['part_id' => $saxophone->id, 'person_id' => $onlyLong->id]);
    Capability::factory()->create(['person_id' => $onlyLong->id, 'song_id' => $song->id, 'part_id' => $saxophone->id]);
    $saxophone->setClashes([namedPart('Vocals')->id]);

    app(MergeParts::class)->handle($sax, collect([$saxophone]));

    expect($both->parts()->pluck('name')->all())->toBe(['Sax'])
        ->and($onlyLong->parts()->pluck('name')->all())->toBe(['Sax'])
        ->and($song->usualParts()->pluck('name')->all())->toBe(['Sax'])
        ->and($slot->fresh()->part_id)->toBe($sax->id)
        ->and($slot->fresh()->person_id)->toBe($onlyLong->id)
        ->and(Capability::query()->where('person_id', $onlyLong->id)->sole()->part_id)->toBe($sax->id)
        ->and($sax->clashIds())->toBe([namedPart('Vocals')->id])
        ->and($saxophone->fresh()->is_active)->toBeFalse()
        ->and($saxophone->fresh()->merged_into_part_id)->toBe($sax->id);
});

it('finds the kept part when someone writes in a merged name again', function (): void {
    $sax = Part::factory()->create(['name' => 'Sax']);
    $saxophone = Part::factory()->create(['name' => 'Saxophone']);
    app(MergeParts::class)->handle($sax, collect([$saxophone]));

    expect(app(Parts::class)->writeIn(User::factory()->create()->person, 'saxophone')->id)->toBe($sax->id);
});

it('starts new songs with the parts marked as default', function (): void {
    expect(AddSong::defaultParts()->pluck('name')->all())->toBe(['Vocals', 'Lead guitar', 'Bass', 'Drums']);

    namedPart('Keys')->update(['is_default' => true]);
    namedPart('Lead guitar')->update(['is_default' => false]);

    expect(AddSong::defaultParts()->pluck('name')->all())->toBe(['Vocals', 'Bass', 'Drums', 'Keys']);
});

it('edits a part: name, changeover times, standard, default for new songs and clashes', function (): void {
    $harmonica = Part::factory()->create(['name' => 'Harmonica']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($harmonica), data: [
            'name' => 'Harmonica',
            'setup_seconds' => 20,
            'clear_seconds' => 10,
            'is_standard' => true,
            'is_default' => false,
            'clashes' => [namedPart('Vocals')->id],
        ])
        ->assertHasNoFormErrors();

    expect($harmonica->fresh())->is_standard->toBeTrue()->setup_seconds->toBe(20)->clear_seconds->toBe(10)
        ->and(namedPart('Vocals')->clashIds())->toContain($harmonica->id);
});

it("won't rename a part to one that's already on the list", function (): void {
    $harmonica = Part::factory()->create(['name' => 'Harmonica']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($harmonica), data: ['name' => 'Bass'])
        ->assertHasFormErrors(['name']);
});

it('tells parts apart by their emoji, but not by capitals', function (): void {
    $guitar = Part::factory()->create(['name' => 'Lead 🎸']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($guitar), data: ['name' => 'lead 🎸'])
        ->assertHasNoFormErrors();
    Livewire::test(ManageParts::class)
        ->callAction('create', data: ['name' => 'Lead 🎤'])
        ->assertHasNoFormErrors();
    Livewire::test(ManageParts::class)
        ->callAction('create', data: ['name' => 'LEAD 🎤'])
        ->assertHasFormErrors(['name']);

    $person = User::factory()->create()->person;

    expect(app(Parts::class)->writeIn($person, 'lead 🎸')->id)->toBe($guitar->id)
        ->and(app(Parts::class)->writeIn($person, 'Lead 🎤')->id)->toBe(namedPart('Lead 🎤')->id)
        ->and(Part::named('Lead 🥁'))->toBeEmpty();
});

it('merges from the table, one part into another or several at once', function (): void {
    $sax = Part::factory()->create(['name' => 'Sax']);
    $saxophone = Part::factory()->create(['name' => 'Saxophone']);
    $tenor = Part::factory()->create(['name' => 'Tenor sax']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('mergeInto')->table($saxophone), data: ['kept_part_id' => $sax->id])
        ->assertHasNoFormErrors();
    Livewire::test(ManageParts::class)
        ->selectTableRecords([$sax->id, $tenor->id])
        ->callAction(TestAction::make('merge')->table()->bulk(), data: ['kept_part_id' => $sax->id])
        ->assertHasNoFormErrors();

    expect(Part::query()->where('is_active', false)->pluck('merged_into_part_id', 'name')->all())
        ->toBe(['Saxophone' => $sax->id, 'Tenor sax' => $sax->id]);
});

it('retires a part so it stops being offered, and adds new ones', function (): void {
    $kazoo = Part::factory()->create(['name' => 'Kazoo']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('retire')->table($kazoo))
        ->callAction(TestAction::make('create'), data: ['name' => 'Fiddle', 'is_standard' => false, 'is_default' => false, 'clashes' => []])
        ->assertHasNoFormErrors();

    $names = $this->getJson(route('api.v1.parts.index'))->json('data.*.name');
    expect($names)->not->toContain('Kazoo')->toContain('Fiddle');
});

it('copies clashes from a part that plays alike', function (): void {
    namedPart('Lead guitar')->setClashes([namedPart('Drums')->id, namedPart('Rhythm guitar')->id]);
    $fiddle = Part::factory()->create(['name' => 'Fiddle']);

    Livewire::test(ManageParts::class)
        ->mountAction(TestAction::make('edit')->table($fiddle))
        ->fillForm(['copy_clashes_from' => namedPart('Lead guitar')->id])
        ->assertSchemaStateSet(fn (array $state): bool => collect($state['clashes'])->sort()->values()->all() === collect([namedPart('Drums')->id, namedPart('Rhythm guitar')->id])->sort()->values()->all())
        ->callMountedAction()
        ->assertHasNoFormErrors();

    expect($fiddle->clashIds())->toEqualCanonicalizing([namedPart('Drums')->id, namedPart('Rhythm guitar')->id]);
});

it('lists parts nobody has set clashes for, until someone saves them', function (): void {
    namedPart('Drums')->setClashes([namedPart('Bass')->id]);
    $tambourine = Part::factory()->create(['name' => 'Tambourine']);
    Part::query()->whereNotIn('name', ['Drums', 'Bass', 'Tambourine'])->update(['clashes_reviewed_at' => now()]);

    expect(Part::query()->clashesToCheck()->pluck('name')->all())->toBe(['Tambourine']);

    Livewire::test(ManageParts::class)
        ->set('activeTab', 'clashes')
        ->assertCanSeeTableRecords([$tambourine])
        ->callAction(TestAction::make('edit')->table($tambourine), data: ['name' => 'Tambourine', 'clashes' => []])
        ->assertHasNoFormErrors();

    expect(Part::query()->clashesToCheck()->count())->toBe(0);
});

it('gives the usual parts short names to start with', function (): void {
    expect(namedPart('Lead guitar')->short_name)->toBe('Lead Gtr')
        ->and(namedPart('Rhythm guitar')->short_name)->toBe('Rhy Gtr')
        ->and(namedPart('Bass')->short_name)->toBeNull();
});

it('sets a short name of up to ten characters, or none', function (): void {
    $saxophone = Part::factory()->create(['name' => 'Saxophone']);

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($saxophone), data: ['short_name' => 'Saxophones!'])
        ->assertHasFormErrors(['short_name']);
    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($saxophone), data: ['short_name' => 'Sax'])
        ->assertHasNoFormErrors();

    expect($saxophone->fresh()->short_name)->toBe('Sax');

    Livewire::test(ManageParts::class)
        ->callAction(TestAction::make('edit')->table($saxophone), data: ['short_name' => ''])
        ->assertHasNoFormErrors();

    expect($saxophone->fresh()->short_name)->toBeNull();
});

it("checks a new part's name and short name against every part's name and short name", function (): void {
    Part::factory()->create(['name' => 'Saxophone', 'short_name' => 'Sax']);

    Livewire::test(ManageParts::class)
        ->callAction('create', data: ['name' => 'sax'])
        ->assertHasFormErrors(['name' => "There's already a part called Saxophone (Sax)."]);
    Livewire::test(ManageParts::class)
        ->callAction('create', data: ['name' => 'Tenor sax', 'short_name' => 'Saxophone'])
        ->assertHasFormErrors(['short_name']);
    Livewire::test(ManageParts::class)
        ->callAction('create', data: ['name' => 'Tenor saxophone', 'short_name' => 'Tenor Sax'])
        ->assertHasNoFormErrors();

    expect(namedPart('Tenor saxophone')->short_name)->toBe('Tenor Sax');
});

it('reuses the part when someone writes in its short name', function (): void {
    $person = User::factory()->create()->person;

    expect(app(Parts::class)->writeIn($person, 'lead gtr')->id)->toBe(namedPart('Lead guitar')->id)
        ->and(Part::named('Lead gtr'))->toHaveCount(1);
});

it("won't bring back a part that was merged into another", function (): void {
    $bass = Part::query()->where('key', 'bass')->sole();
    $bassGuitar = Part::factory()->create(['name' => 'Bass guitar', 'is_active' => false, 'merged_into_part_id' => $bass->id]);

    expect(fn () => (new UpdatePart)->bringBack($bassGuitar))->toThrow(ValidationException::class);
    expect($bassGuitar->fresh()->is_active)->toBeFalse();
});
