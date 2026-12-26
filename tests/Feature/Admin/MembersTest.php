<?php

use App\Actions\People\RemoveMember;
use App\Filament\Resources\Users\Pages\ListUsers;
use App\Filament\Resources\Users\Pages\ViewUser;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Notifications\Account\ChooseNewPassword;
use App\Notifications\Account\ConfirmEmail;
use Filament\Actions\Testing\TestAction;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;

beforeEach(function (): void {
    Notification::fake();
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Admin']));
});

function adminMember(array $attributes = []): User
{
    $user = User::factory()->create($attributes);
    $user->person->forceFill(['name' => $user->name])->save();

    return $user;
}

it('lists members with who needs a look in tabs', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor']);
    $waiting = User::factory()->unverified()->create(['name' => 'Waiting Wendy']);
    $gone = adminMember(['name' => 'Gone Gary']);
    $gone->forceFill(['removed_at' => now()])->save();

    Livewire::test(ListUsers::class)
        ->assertCanSeeTableRecords([$sam, $waiting])
        ->assertCanNotSeeTableRecords([$gone])
        ->set('activeTab', 'unconfirmed')
        ->assertCanSeeTableRecords([$waiting])
        ->assertCanNotSeeTableRecords([$sam])
        ->set('activeTab', 'removed')
        ->assertCanSeeTableRecords([$gone]);
});

it('sends links, confirms an email and switches inviting and admin', function (): void {
    $sam = User::factory()->unverified()->create();

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('resendConfirmation')->table($sam))
        ->callAction(TestAction::make('sendLogInLink')->table($sam))
        ->callAction(TestAction::make('markConfirmed')->table($sam))
        ->callAction(TestAction::make('toggleInviting')->table($sam))
        ->callAction(TestAction::make('toggleAdmin')->table($sam));

    Notification::assertSentTo($sam, ConfirmEmail::class);
    Notification::assertSentTo($sam, ChooseNewPassword::class);
    $sam->refresh();
    expect($sam->isConfirmed())->toBeTrue()
        ->and($sam->can_invite)->toBeFalse()
        ->and($sam->is_admin)->toBeTrue();
});

it("won't let an admin remove or demote themselves", function (): void {
    Livewire::test(ListUsers::class)
        ->assertActionHidden(TestAction::make('remove')->table(auth()->user()))
        ->assertActionHidden(TestAction::make('toggleAdmin')->table(auth()->user()));
});

it('removes a member by anonymising them, keeping their slots and links', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    $invited = User::factory()->invitedBy($sam)->create();
    $sam->person->parts()->attach(Part::query()->where('name', 'Bass')->sole());
    Notice::factory()->create(['person_id' => $sam->person->id]);

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('remove')->table($sam), data: ['confirm_name' => 'Sam'])
        ->assertHasFormErrors(['confirm_name']);
    expect($sam->fresh()->isRemoved())->toBeFalse();

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('remove')->table($sam), data: ['confirm_name' => 'Sam Taylor'])
        ->assertHasNoFormErrors();

    $sam->refresh();
    expect($sam->name)->toBe(Person::FORMER_MEMBER_NAME)
        ->and($sam->email)->toBe("removed-{$sam->id}@backstage.invalid")
        ->and($sam->password)->toBeNull()
        ->and($sam->isRemoved())->toBeTrue()
        ->and($sam->isLockedOut())->toBeTrue()
        ->and($sam->person->isAnonymised())->toBeTrue()
        ->and($sam->person->displayName())->toBe('Former member')
        ->and($sam->person->parts()->count())->toBe(0)
        ->and(Notice::query()->where('person_id', $sam->person->id)->count())->toBe(0)
        ->and($invited->fresh()->invited_by_user_id)->toBe($sam->id);

    $this->postJson(route('api.v1.login'), ['email' => 'sam@example.com', 'password' => 'password'])->assertUnprocessable();
});

it('shows one member with what they play and who they invited', function (): void {
    $jo = adminMember(['name' => 'Jo Bloggs']);
    User::factory()->invitedBy($jo)->create(['name' => 'Sam Taylor']);
    $jo->person->parts()->attach(Part::query()->where('name', 'Drums')->sole());

    Livewire::test(ViewUser::class, ['record' => $jo->id])
        ->assertSee('Jo Bloggs')
        ->assertSee('Drums')
        ->assertSee('Sam Taylor');
});

it('frees parts a removed member held on sets still to play, telling whoever runs them', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor']);
    $priya = adminMember(['name' => 'Priya Shah']);
    $upcoming = Set::factory()->create(['owner_person_id' => $priya->person->id, 'name' => 'Funk set']);
    $played = Set::factory()->played()->create(['owner_person_id' => $priya->person->id]);
    $bass = Slot::factory()->for(SetSong::factory()->for($upcoming)->for(Song::factory()->create(['title' => 'Valerie'])))->forPart('bass')->takenBy($sam->person)->create();
    $history = Slot::factory()->for(SetSong::factory()->for($played))->forPart('bass')->takenBy($sam->person)->create();

    app(RemoveMember::class)->handle($sam);

    expect($bass->fresh()->person_id)->toBeNull()
        ->and($history->fresh()->person_id)->toBe($sam->person->id)
        ->and(Notice::query()->where('person_id', $priya->person->id)->sole()->text())
        ->toBe('Sam Taylor left Backstage, so bass on Valerie is free');
});

it('removes a member\'s photo for good, back to their initials (agreed 2026-12-26)', function (): void {
    Storage::fake(config('filesystems.photos_disk'));
    $sam = adminMember(['name' => 'Sam Taylor']);
    $plain = adminMember(['name' => 'No Photo Nell']);
    $path = "photos/{$sam->person->id}/a.webp";
    Storage::disk(config('filesystems.photos_disk'))->put($path, 'webp');
    $sam->person->forceFill(['photo_path' => $path])->save();

    Livewire::test(ListUsers::class)
        ->assertActionHidden(TestAction::make('removePhoto')->table($plain))
        ->callAction(TestAction::make('removePhoto')->table($sam))
        ->assertNotified('Photo removed.');

    expect($sam->person->fresh()->photo_path)->toBeNull();
    Storage::disk(config('filesystems.photos_disk'))->assertMissing($path);
});
