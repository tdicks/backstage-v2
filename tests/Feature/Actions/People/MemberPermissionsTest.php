<?php

use App\Actions\People\MemberPermissions;
use App\Models\User;
use Illuminate\Validation\ValidationException;

it('makes a member an admin and takes it away while another admin is left', function (): void {
    $priya = User::factory()->admin()->create();
    $sam = User::factory()->create();
    $permissions = new MemberPermissions;

    expect($permissions->setAdmin($priya, $sam, true)->is_admin)->toBeTrue()
        ->and($permissions->setAdmin($priya, $sam, false)->is_admin)->toBeFalse();
});

it('always keeps one admin, not counting removed members', function (): void {
    $priya = User::factory()->admin()->create();
    $sam = User::factory()->admin()->create(['name' => 'Sam Taylor']);
    $priya->forceFill(['removed_at' => now()])->save();

    expect(fn () => (new MemberPermissions)->setAdmin($priya, $sam, false))
        ->toThrow(ValidationException::class, 'Sam Taylor is the only admin. Make someone else an admin first.');
    expect($sam->fresh()->is_admin)->toBeTrue();
});

it("won't let an admin take their own admin rights away", function (): void {
    $priya = User::factory()->admin()->create();
    User::factory()->admin()->create();

    expect(fn () => (new MemberPermissions)->setAdmin($priya, $priya, false))
        ->toThrow(ValidationException::class, 'Another admin has to take your admin rights away.');
});

it('turns inviting on and off', function (): void {
    $sam = User::factory()->create(['can_invite' => true]);

    expect((new MemberPermissions)->setInviting($sam, false)->can_invite)->toBeFalse();
});
