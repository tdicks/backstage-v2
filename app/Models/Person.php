<?php

namespace App\Models;

use Database\Factories\PersonFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Anyone who can appear on a sheet. With a user it's an account; without one it's a guest
 * (joined by link or written in by a host or set owner). Never deleted: leaving anonymises.
 */
#[Fillable(['name'])]
class Person extends Model
{
    /** @use HasFactory<PersonFactory> */
    use HasFactory;

    public const string FORMER_MEMBER_NAME = 'Former member';

    protected $table = 'people';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'anonymised_at' => 'datetime',
            'show_in_people' => 'boolean',
            'hidden_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * "I can play this": parts this person can play on songbook songs.
     *
     * @return HasMany<Capability, $this>
     */
    public function capabilities(): HasMany
    {
        return $this->hasMany(Capability::class);
    }

    /** @return HasMany<Slot, $this> */
    public function slots(): HasMany
    {
        return $this->hasMany(Slot::class);
    }

    /** @return HasMany<Attendance, $this> */
    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    /** @return HasMany<Set, $this> */
    public function ownedSets(): HasMany
    {
        return $this->hasMany(Set::class, 'owner_person_id');
    }

    /**
     * The parts this person plays, used to highlight gaps for them.
     *
     * @return BelongsToMany<Part, $this>
     */
    public function parts(): BelongsToMany
    {
        return $this->belongsToMany(Part::class, 'person_parts')->withTimestamps();
    }

    /** The name the sheet shows: "Former member" once someone has left. */
    public function displayName(): string
    {
        return $this->isAnonymised() ? self::FORMER_MEMBER_NAME : $this->name;
    }

    /** Where their photo is served, to members only; null shows their initials. */
    public function photoUrl(): ?string
    {
        if ($this->photo_path === null || $this->isAnonymised()) {
            return null;
        }

        return route('api.v1.people.photo', ['person' => $this->id, 'v' => pathinfo($this->photo_path, PATHINFO_FILENAME)], absolute: false);
    }

    public function isGuest(): bool
    {
        return $this->user_id === null && ! $this->isAnonymised() && $this->merged_into_person_id === null;
    }

    /**
     * Written-in guests still on their own: no account, not a former member, not yet matched to a
     * member or merged into another guest.
     *
     * @param  Builder<Person>  $query
     */
    /**
     * Members People lists (agreed 2026-12-26): with an account that isn't waiting on its email,
     * not former members, and who haven't turned off "Show me in People".
     */
    #[Scope]
    protected function listed(Builder $query): void
    {
        $query->whereHas('user', fn (Builder $users) => $users->notLockedOut())->whereNull('anonymised_at')->where('show_in_people', true);
    }

    /**
     * Hidden accounts (test accounts, agreed 2026-12-28) are left out of every list of people for
     * everyone but admins: People, going and playing lists, name pickers and Search everything.
     * They still show on any sheet they're on.
     *
     * @param  Builder<Person>  $query
     */
    #[Scope]
    protected function seenBy(Builder $query, ?User $viewer): void
    {
        if (! ($viewer?->is_admin ?? false)) {
            $query->whereNull('people.hidden_at');
        }
    }

    /** The same rule for people already loaded, such as a jam's attendances. */
    public function isHiddenFrom(?User $viewer): bool
    {
        return $this->hidden_at !== null && ! ($viewer?->is_admin ?? false);
    }

    public function isHidden(): bool
    {
        return $this->hidden_at !== null;
    }

    #[Scope]
    protected function guests(Builder $query): void
    {
        $query->whereNull('user_id')->whereNull('anonymised_at')->whereNull('merged_into_person_id');
    }

    public function isAnonymised(): bool
    {
        return $this->anonymised_at !== null;
    }
}
