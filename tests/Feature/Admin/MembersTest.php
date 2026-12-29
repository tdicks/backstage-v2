<?php

use App\Actions\People\MergeMembers;
use App\Actions\People\RemoveMember;
use App\Filament\Resources\Users\Pages\ListUsers;
use App\Filament\Resources\Users\Pages\ViewUser;
use App\Models\Attendance;
use App\Models\Jam;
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
use Illuminate\Validation\ValidationException;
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

it('edits a member’s details through the same action as You', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    $sam->markEmailAsVerified();
    $drums = Part::query()->where('key', 'drums')->sole();
    $keys = Part::query()->where('key', 'keys')->sole();

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('editDetails')->table($sam), data: [
            'name' => 'Sam Rivers',
            'email' => 'Sam.Rivers@example.com',
            'bio' => '  Drums mostly, keys at a push.  ',
            'show_in_people' => false,
            'part_ids' => [$drums->id, $keys->id],
        ])
        ->assertHasNoFormErrors()
        ->assertNotified('Saved Sam Rivers’s details');

    $sam->refresh();
    expect($sam->name)->toBe('Sam Rivers')
        ->and($sam->person->name)->toBe('Sam Rivers')
        ->and($sam->email)->toBe('sam.rivers@example.com')
        ->and($sam->isConfirmed())->toBeFalse()
        ->and($sam->person->bio)->toBe('Drums mostly, keys at a push.')
        ->and($sam->person->show_in_people)->toBeFalse()
        ->and($sam->person->parts()->pluck('key')->sort()->values()->all())->toBe(['drums', 'keys']);
    Notification::assertSentTo($sam, ConfirmEmail::class);
});

it('keeps the email and its confirmation when only other details change', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    $sam->markEmailAsVerified();

    Livewire::test(ViewUser::class, ['record' => $sam->id])
        ->callAction('editDetails', data: ['name' => 'Sam T', 'email' => 'sam@example.com', 'bio' => '', 'show_in_people' => true, 'part_ids' => []])
        ->assertHasNoFormErrors();

    expect($sam->fresh()->isConfirmed())->toBeTrue()
        ->and($sam->fresh()->name)->toBe('Sam T');
    Notification::assertNothingSentTo($sam);
});

it("won't give a member an email another account has, and saves nothing", function (): void {
    adminMember(['email' => 'taken@example.com']);
    $sam = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('editDetails')->table($sam), data: ['name' => 'Sam Rivers', 'email' => 'taken@example.com', 'bio' => '', 'show_in_people' => true, 'part_ids' => []])
        ->assertNotified("There's already an account for taken@example.com.");

    expect($sam->fresh()->email)->toBe('sam@example.com')
        ->and($sam->fresh()->name)->toBe('Sam Taylor');
});

it('hides a test account from lists, and shows it again', function (): void {
    $tester = adminMember(['name' => 'Test Tom']);

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('toggleHidden')->table($tester))
        ->set('activeTab', 'hidden')
        ->assertCanSeeTableRecords([$tester]);

    expect($tester->person->fresh()->isHidden())->toBeTrue();

    Livewire::test(ListUsers::class)->callAction(TestAction::make('toggleHidden')->table($tester));

    expect($tester->person->fresh()->isHidden())->toBeFalse();
});

it('brings back a removed member under a new name and email, with their past sets', function (): void {
    $sam = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    $played = Slot::factory()->for(SetSong::factory()->for(Set::factory()->create(['played_at' => now()->subWeek()])))->forPart('drums')->create(['person_id' => $sam->person->id]);
    app(RemoveMember::class)->handle($sam);

    Livewire::test(ListUsers::class)
        ->set('activeTab', 'removed')
        ->callAction(TestAction::make('bringBack')->table($sam), data: ['name' => 'Sam Rivers', 'email' => 'Sam.Rivers@example.com'])
        ->assertHasNoFormErrors()
        ->assertNotified('Sam Rivers is back. A link to choose a password went to sam.rivers@example.com.');

    $sam->refresh();
    expect($sam->isRemoved())->toBeFalse()
        ->and($sam->isLockedOut())->toBeFalse()
        ->and($sam->email)->toBe('sam.rivers@example.com')
        ->and($sam->person->isAnonymised())->toBeFalse()
        ->and($sam->person->displayName())->toBe('Sam Rivers')
        ->and($played->fresh()->person_id)->toBe($sam->person->id);
    Notification::assertSentTo($sam, ChooseNewPassword::class);
});

it("won't bring a member back with an email another account has", function (): void {
    adminMember(['email' => 'taken@example.com']);
    $sam = adminMember(['name' => 'Sam Taylor']);
    app(RemoveMember::class)->handle($sam);

    Livewire::test(ListUsers::class)
        ->set('activeTab', 'removed')
        ->callAction(TestAction::make('bringBack')->table($sam), data: ['name' => 'Sam Rivers', 'email' => 'taken@example.com'])
        ->assertNotified("There's already an account for taken@example.com.");

    expect($sam->fresh()->isRemoved())->toBeTrue();
});

it('merges a member’s second account into the one they keep', function (): void {
    $old = adminMember(['name' => 'Sam T', 'email' => 'sam.old@example.com']);
    $kept = adminMember(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    $jam = Jam::factory()->create(['host_person_id' => $old->person->id]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $old->person->id]);
    $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('drums')->create(['person_id' => $old->person->id]);
    Attendance::factory()->for($jam)->for($old->person)->create();
    $old->person->parts()->attach(Part::query()->where('key', 'drums')->sole());

    Livewire::test(ListUsers::class)
        ->callAction(TestAction::make('mergeInto')->table($old), data: ['kept_user_id' => $kept->id])
        ->assertNotified('Merged into Sam Taylor');

    expect($slot->fresh()->person_id)->toBe($kept->person->id)
        ->and($set->fresh()->owner_person_id)->toBe($kept->person->id)
        ->and($jam->fresh()->host_person_id)->toBe($kept->person->id)
        ->and($kept->person->attendances()->where('jam_id', $jam->id)->exists())->toBeTrue()
        ->and($kept->person->parts()->pluck('key')->all())->toBe(['drums'])
        ->and($old->fresh()->isRemoved())->toBeTrue()
        ->and($kept->fresh()->email)->toBe('sam@example.com');
});

it('won’t merge away the account you’re using, or merge an account into itself', function (): void {
    $sam = adminMember();

    Livewire::test(ListUsers::class)->assertActionHidden(TestAction::make('mergeInto')->table(auth()->user()));
    expect(fn () => app(MergeMembers::class)->handle(auth()->user(), $sam, $sam))->toThrow(ValidationException::class);
    expect(fn () => app(MergeMembers::class)->handle(auth()->user(), $sam, auth()->user()))->toThrow(ValidationException::class);
});
