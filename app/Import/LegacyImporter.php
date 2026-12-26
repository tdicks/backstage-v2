<?php

namespace App\Import;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Enums\SongMatch;
use App\Enums\SongReviewDecision;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;
use Throwable;

/**
 * Imports v1's data into v2 (see .ai/rules/domain/data-import.md). Re-runnable: rows already in
 * `legacy_imports` are skipped. A dry run does everything inside a transaction and rolls it back,
 * so the report is exact and nothing is written.
 */
class LegacyImporter
{
    /** The v1 tables read, in the order they are imported. */
    public const array TABLES = [
        'slot_types', 'slot_type_conflicts', 'users', 'social_accounts', 'jam_standard_songs',
        'jam_standard_slots', 'jam_standard_user_slots', 'jam_sessions', 'sets', 'songs', 'slots',
        'jam_session_attendances', 'jam_session_sign_ins',
    ];

    private ImportReport $report;

    /** @var array<string, int> lowercased part key or name => part id */
    private array $partIds = [];

    /** @var array<string, int>|null lowercased name => person id, for names only one member has */
    private ?array $memberIds = null;

    /** @var array<string, Song|null> "normalised title|normalised artist" => oldest exact match */
    private array $exactSongs = [];

    public function __construct(
        private readonly LegacySource $legacy,
        private readonly LegacyMap $map,
        private readonly SongNormaliser $normaliser,
        private readonly SongDecisions $decisions,
    ) {}

    public function run(bool $isDryRun = false): ImportReport
    {
        $this->report = new ImportReport($isDryRun);

        foreach (self::TABLES as $table) {
            $this->report->expect($table);
        }
        $this->map->flush();
        $this->partIds = [];
        $this->memberIds = null;
        $this->exactSongs = [];

        DB::beginTransaction();

        try {
            $this->importParts();
            $this->importPartConflicts();
            $this->importPeople();
            $this->reportSocialLogins();
            $this->importStandards();
            $this->importStandardParts();
            $this->importCapabilities();
            $this->importJams();
            $this->importSets();
            $this->importSetSongs();
            $this->importSlots();
            $this->importAttendance();
            $this->importCheckIns();
            $this->map->save();
        } catch (Throwable $exception) {
            DB::rollBack();
            $this->map->flush();

            throw $exception;
        }

        if ($isDryRun) {
            DB::rollBack();
            $this->map->flush();
        } else {
            DB::commit();
        }

        return $this->report;
    }

    /** v1 `slot_types` → standard parts, matched by key. */
    private function importParts(): void
    {
        $this->loadParts();

        foreach ($this->legacy->rows('slot_types') as $row) {
            $this->report->read('slot_types');

            if ($this->map->find('slot_types', $row->id) !== null) {
                $this->report->already('slot_types');

                continue;
            }

            $part = Part::query()->where('key', $row->key)->first() ?? new Part;
            $part->forceFill([
                'key' => $part->exists ? $part->key : $row->key,
                'name' => $part->exists ? $part->name : $row->name,
                'position' => $row->sort_order,
                'is_active' => (bool) $row->active,
                'is_standard' => true,
            ])->save();

            $this->map->remember('slot_types', $row->id, $part);
            $this->rememberPart($part, $row->name);
            $this->report->imported('slot_types');
        }
    }

    /** v1 `slot_type_conflicts` → pairs of parts one person can't cover on the same song. */
    private function importPartConflicts(): void
    {
        foreach ($this->legacy->rows('slot_type_conflicts') as $row) {
            $this->report->read('slot_type_conflicts');
            $partId = $this->map->find('slot_types', $row->slot_type_id);
            $conflictingPartId = $this->map->find('slot_types', $row->conflicting_slot_type_id);

            if ($partId === null || $conflictingPartId === null) {
                $this->report->skip('slot_type_conflicts', $row->id, 'A part in the pair was not imported.');

                continue;
            }

            $exists = DB::table('part_conflicts')->where('part_id', $partId)->where('conflicting_part_id', $conflictingPartId)->exists();

            if ($exists) {
                $this->report->already('slot_type_conflicts');

                continue;
            }

            DB::table('part_conflicts')->insert([
                'part_id' => $partId,
                'conflicting_part_id' => $conflictingPartId,
                'created_at' => $row->created_at ?? now(),
                'updated_at' => $row->updated_at ?? now(),
            ]);
            $this->report->imported('slot_type_conflicts');
        }
    }

    /**
     * v1 `users` → a person each, with an account unless they deleted it (then "Former member").
     * Password hashes carry over untouched. An account whose email is already in v2 is reused.
     * The parts someone said they can cover become the parts they play.
     */
    private function importPeople(): void
    {
        foreach ($this->legacy->rows('users') as $row) {
            $this->report->read('users');

            if ($this->map->find('users', $row->id) !== null) {
                $this->report->already('users');

                continue;
            }

            $person = (bool) $row->is_deleted_account ? $this->formerMember($row) : $this->accountPerson($row);
            $this->map->remember('users', $row->id, $person);
            $this->importPartsPlayed($person, $row);
            $this->report->imported('users');
        }
    }

    private function formerMember(stdClass $row): Person
    {
        $person = new Person;
        $person->forceFill([
            'name' => Person::FORMER_MEMBER_NAME,
            'anonymised_at' => $row->deleted_account_at ?? $row->updated_at ?? now(),
            'created_at' => $row->created_at,
        ])->save();

        return $person;
    }

    private function accountPerson(stdClass $row): Person
    {
        $user = User::query()->whereRaw('lower(email) = ?', [Str::lower($row->email)])->first();

        if ($user === null) {
            $userId = DB::table('users')->insertGetId([
                'name' => $row->name,
                'email' => $row->email,
                'email_verified_at' => $row->email_verified_at ?? $row->created_at ?? now(),
                'password' => $row->password,
                'remember_token' => $row->remember_token,
                'is_admin' => (bool) $row->is_admin,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ]);
            $user = User::query()->findOrFail($userId);
        } elseif ((bool) $row->is_admin && ! $user->is_admin) {
            $user->forceFill(['is_admin' => true])->save();
        }

        $person = $user->person ?? new Person;

        if (! $person->exists) {
            $person->forceFill([
                'user_id' => $user->id,
                'name' => $row->name,
                // v1's bio and "Hide me from the directory" carry over (agreed 2026-12-26).
                'bio' => filled($row->bio ?? null) ? trim($row->bio) : null,
                'show_in_people' => ! (bool) ($row->hide_from_directory ?? false),
                'created_at' => $row->created_at,
            ])->save();
        }

        return $person;
    }

    /** v1 `slot_coverage` (part name => "can" / "wont_cover", or a plain list of names). */
    private function importPartsPlayed(Person $person, stdClass $row): void
    {
        $coverage = json_decode((string) ($row->slot_coverage ?? ''), true);

        if (! is_array($coverage)) {
            return;
        }

        $partIds = [];

        foreach ($coverage as $name => $state) {
            if (is_int($name)) {
                $partIds[] = $this->partIdFor((string) $state);
            } elseif ($state === 'can') {
                $partIds[] = $this->partIdFor((string) $name);
            }
        }

        $person->parts()->syncWithoutDetaching(array_unique($partIds));
    }

    /** v2 has no social logins yet, so these are counted and reported, not imported. */
    private function reportSocialLogins(): void
    {
        foreach ($this->legacy->rows('social_accounts') as $row) {
            $this->report->read('social_accounts');
            $this->report->skip('social_accounts', $row->id, "v2 doesn't have social logins yet.");
        }
    }

    /** v1 `jam_standard_songs` → songbook songs flagged standard (inactive ones are not standard). */
    private function importStandards(): void
    {
        foreach ($this->legacy->rows('jam_standard_songs') as $row) {
            $this->report->read('jam_standard_songs');

            if ($this->map->find('jam_standard_songs', $row->id) !== null) {
                $this->report->already('jam_standard_songs');

                continue;
            }

            $song = $this->songFor('jam_standard_songs', $row, $this->map->find('users', $row->created_by_user_id));

            if ((bool) $row->is_active && ! $song->is_standard) {
                $song->forceFill(['is_standard' => true])->save();
            }

            $this->map->remember('jam_standard_songs', $row->id, $song);
            $this->report->imported('jam_standard_songs');
        }
    }

    /** v1 `jam_standard_slots` → a standard's usual parts, in order. */
    private function importStandardParts(): void
    {
        $usualParts = DB::table('song_parts')->get(['song_id', 'part_id'])
            ->mapWithKeys(fn (stdClass $row): array => ["{$row->song_id}:{$row->part_id}" => true])
            ->all();

        $newUsualParts = [];

        foreach ($this->legacy->rows('jam_standard_slots') as $row) {
            $this->report->read('jam_standard_slots');
            $songId = $this->map->find('jam_standard_songs', $row->jam_standard_song_id);

            if ($songId === null) {
                $this->report->skip('jam_standard_slots', $row->id, 'Its standard was not imported.');

                continue;
            }

            $partId = $this->partIdFor($row->name);
            if (isset($usualParts["{$songId}:{$partId}"])) {
                $this->report->already('jam_standard_slots');

                continue;
            }

            $newUsualParts[] = [
                'song_id' => $songId,
                'part_id' => $partId,
                'position' => $row->position,
                'created_at' => now(),
                'updated_at' => now(),
            ];
            $usualParts["{$songId}:{$partId}"] = true;
            $this->report->imported('jam_standard_slots');
        }

        foreach (array_chunk($newUsualParts, 500) as $batch) {
            DB::table('song_parts')->insert($batch);
        }
    }

    /** v1 `jam_standard_user_slots` → "I can play this". */
    private function importCapabilities(): void
    {
        $capabilities = Capability::query()->toBase()->get(['person_id', 'song_id', 'part_id'])
            ->mapWithKeys(fn (stdClass $row): array => ["{$row->person_id}:{$row->song_id}:{$row->part_id}" => true])
            ->all();

        $newCapabilities = [];

        foreach ($this->legacy->rows('jam_standard_user_slots') as $row) {
            $this->report->read('jam_standard_user_slots');
            $songId = $this->map->find('jam_standard_songs', $row->jam_standard_song_id);
            $personId = $this->map->find('users', $row->user_id);

            if ($songId === null || $personId === null) {
                $this->report->skip('jam_standard_user_slots', $row->id, 'Its standard or person was not imported.');

                continue;
            }

            $partId = $this->partIdFor($row->slot_name);
            if (isset($capabilities["{$personId}:{$songId}:{$partId}"])) {
                $this->report->already('jam_standard_user_slots');

                continue;
            }

            $newCapabilities[] = [
                'person_id' => $personId,
                'song_id' => $songId,
                'part_id' => $partId,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ];
            $capabilities["{$personId}:{$songId}:{$partId}"] = true;
            $this->report->imported('jam_standard_user_slots');
        }

        foreach (array_chunk($newCapabilities, 500) as $batch) {
            DB::table('capabilities')->insert($batch);
        }
    }

    /** v1 `jam_sessions` → jams. Deleted ones are skipped until the brief settles whether to keep them. */
    private function importJams(): void
    {
        foreach ($this->legacy->rows('jam_sessions') as $row) {
            $this->report->read('jam_sessions');

            if ($this->map->find('jam_sessions', $row->id) !== null) {
                $this->report->already('jam_sessions');

                continue;
            }

            if ($row->deleted_at !== null) {
                $this->report->skip('jam_sessions', $row->id, 'Deleted in v1.');

                continue;
            }

            $isFinished = (bool) $row->is_closed || (bool) $row->is_archived;
            $status = match (true) {
                $isFinished => JamStatus::Finished,
                (bool) $row->is_live => JamStatus::InSession,
                default => JamStatus::Upcoming,
            };

            $jam = new Jam;
            $jam->forceFill([
                'name' => $row->name,
                'starts_on' => $row->date,
                'description' => $row->description,
                'host_person_id' => $this->map->find('users', $row->jam_manager_id),
                'status' => $status,
                'is_taking_names' => ! $isFinished,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ])->save();

            $this->map->remember('jam_sessions', $row->id, $jam);
            $this->report->imported('jam_sessions');
        }
    }

    /** v1 `sets` → sets with their collaborators. Deleted sets, and sets of skipped jams, are skipped. */
    private function importSets(): void
    {
        foreach ($this->legacy->rows('sets') as $row) {
            $this->report->read('sets');

            if ($this->map->find('sets', $row->id) !== null) {
                $this->report->already('sets');

                continue;
            }

            if ($row->deleted_at !== null) {
                $this->report->skip('sets', $row->id, 'Deleted in v1.');

                continue;
            }

            $jamId = $this->map->find('jam_sessions', $row->jam_session_id);
            $ownerId = $this->map->find('users', $row->owner_id);

            if ($row->jam_session_id !== null && $jamId === null) {
                $this->report->skip('sets', $row->id, 'Its jam was not imported.');

                continue;
            }

            if ($ownerId === null) {
                $this->report->skip('sets', $row->id, 'Its owner was not imported.');

                continue;
            }

            $set = new Set;
            $set->forceFill([
                'jam_id' => $jamId,
                'owner_person_id' => $ownerId,
                'name' => $row->name,
                'description' => $row->description,
                'position' => $row->position,
                'is_taking_names' => (bool) $row->signups_open,
                'anyone_can_take' => (bool) $row->free_for_all,
                'takes_song_asks' => (bool) $row->song_requests,
                'played_at' => (bool) $row->performed ? ($row->updated_at ?? now()) : null,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ])->save();

            $collaboratorIds = collect(json_decode((string) ($row->collaborator_ids ?? ''), true) ?: [])
                ->map(fn (mixed $userId): ?int => $this->map->find('users', is_numeric($userId) ? (int) $userId : null))
                ->filter(fn (?int $personId): bool => $personId !== null && $personId !== $ownerId)
                ->unique()
                ->values()
                ->all();
            $set->collaborators()->syncWithoutDetaching($collaboratorIds);

            $this->map->remember('sets', $row->id, $set);
            $this->report->imported('sets');
        }
    }

    /** v1 `songs` (a copy per set) → a set song pointing at the one songbook song. */
    private function importSetSongs(): void
    {
        /** @var array<int, stdClass> set id => its owner and when it was played */
        $sets = [];

        foreach ($this->legacy->rows('songs') as $row) {
            $this->report->read('songs');

            if ($this->map->find('songs', $row->id) !== null) {
                $this->report->already('songs');

                continue;
            }

            $setId = $this->map->find('sets', $row->set_id);

            if ($setId === null) {
                $this->report->skip('songs', $row->id, 'Its set was not imported.');

                continue;
            }

            $standardId = $this->map->find('jam_standard_songs', $row->jam_standard_song_id);
            $song = $standardId !== null
                ? Song::query()->findOrFail($standardId)
                : $this->songFor('songs', $row, ($sets[$setId] ??= $this->setFacts($setId))->owner_person_id);

            $setSong = new SetSong;
            $setSong->forceFill([
                // v1 only knew whether a whole set was performed, so each of its songs counts as played.
                'played_at' => ($sets[$setId] ??= $this->setFacts($setId))->played_at,
                'set_id' => $setId,
                'song_id' => $song->id,
                'position' => $row->position,
                'notes' => $row->notes,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ])->save();

            $this->map->remember('songs', $row->id, $setSong);
            $this->report->imported('songs');
        }
    }

    /**
     * v1 `slots` → slots. A name written in by hand goes to the member with exactly that name, or
     * else becomes a guest, one per name per jam. Someone down twice for the same part on a song
     * keeps one; the other is imported as a free slot and reported.
     */
    private function importSlots(): void
    {
        $takenSlots = Slot::query()->whereNotNull('person_id')->toBase()->get(['set_song_id', 'person_id', 'part_id'])
            ->mapWithKeys(fn (stdClass $row): array => ["{$row->set_song_id}:{$row->person_id}:{$row->part_id}" => true])
            ->all();

        foreach ($this->legacy->rows('slots') as $row) {
            $this->report->read('slots');

            if ($this->map->find('slots', $row->id) !== null) {
                $this->report->already('slots');

                continue;
            }

            $setSongId = $this->map->find('songs', $row->song_id);

            if ($setSongId === null) {
                $this->report->skip('slots', $row->id, 'Its song was not imported.');

                continue;
            }

            $personId = $row->user_id !== null
                ? $this->map->find('users', $row->user_id)
                : $this->writtenInPersonIdFor($setSongId, $row->manual_performer_name);

            $partId = $this->partIdFor($row->name);

            if ($personId !== null && isset($takenSlots["{$setSongId}:{$personId}:{$partId}"])) {
                $this->report->skip('slots', $row->id, 'The same person is already down for this part on this song; imported as a free slot.');
                $personId = null;
            }

            $slot = new Slot;
            $slot->forceFill([
                'set_song_id' => $setSongId,
                'part_id' => $partId,
                'person_id' => $personId,
                'position' => $row->position,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ])->save();

            if ($personId !== null) {
                $takenSlots["{$setSongId}:{$personId}:{$partId}"] = true;
            }

            $this->map->remember('slots', $row->id, $slot);
            $this->report->imported('slots');
        }
    }

    /** v1 `jam_session_attendances` → attendance (going / maybe / not going). */
    private function importAttendance(): void
    {
        foreach ($this->legacy->rows('jam_session_attendances') as $row) {
            $this->report->read('jam_session_attendances');
            $attendance = $this->attendanceFor('jam_session_attendances', $row);

            if ($attendance === null) {
                continue;
            }

            if ($attendance->exists) {
                $this->report->already('jam_session_attendances');

                continue;
            }

            $attendance->forceFill([
                'status' => match ($row->status) {
                    'going' => AttendanceStatus::Coming,
                    'not_going' => AttendanceStatus::NotComing,
                    default => AttendanceStatus::Maybe,
                },
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
            ])->save();
            $this->report->imported('jam_session_attendances');
        }
    }

    /** v1 `jam_session_sign_ins` → checked in at the door (and so coming). */
    private function importCheckIns(): void
    {
        foreach ($this->legacy->rows('jam_session_sign_ins') as $row) {
            $this->report->read('jam_session_sign_ins');
            $attendance = $this->attendanceFor('jam_session_sign_ins', $row);

            if ($attendance === null) {
                continue;
            }

            if ($attendance->checked_in_at !== null) {
                $this->report->already('jam_session_sign_ins');

                continue;
            }

            $attendance->forceFill([
                'status' => AttendanceStatus::Coming,
                'checked_in_at' => $row->signed_in_at,
            ])->save();
            $this->report->imported('jam_session_sign_ins');
        }
    }

    private function attendanceFor(string $table, stdClass $row): ?Attendance
    {
        $jamId = $this->map->find('jam_sessions', $row->jam_session_id);
        $personId = $this->map->find('users', $row->user_id);

        if ($jamId === null || $personId === null) {
            $this->report->skip($table, $row->id, 'Its jam or person was not imported.');

            return null;
        }

        return Attendance::query()->where('jam_id', $jamId)->where('person_id', $personId)->first()
            ?? (new Attendance)->forceFill(['jam_id' => $jamId, 'person_id' => $personId]);
    }

    /**
     * The songbook song for a v1 song row: an exact normalised match if there is one, otherwise a
     * new song with the clean title. A new song that nearly matches one already there goes on the
     * review list rather than being merged, unless a saved review decision says what to do.
     */
    private function songFor(string $legacyTable, stdClass $row, ?int $addedByPersonId): Song
    {
        $decision = $this->decisions->for($row->title, $row->artist);

        if ($decision !== null && $decision['decision'] !== SongReviewDecision::KeepSeparate) {
            $merged = $decision['decision'] === SongReviewDecision::Merge ? $this->exactSong((string) $decision['title'], (string) $decision['artist']) : null;

            if ($merged !== null) {
                return $merged;
            }

            if ($decision['decision'] === SongReviewDecision::FixTitle) {
                $row = (object) [...(array) $row, 'title' => (string) $decision['title'], 'artist' => (string) $decision['artist']];
            }
        }

        $existing = $this->exactSong($row->title, $row->artist);

        if ($existing !== null) {
            return $existing;
        }

        $title = $this->normaliser->title($row->title);
        $artist = $this->normaliser->artist($row->artist);

        $song = new Song;
        $song->forceFill([
            'title' => $this->normaliser->displayTitle($row->title),
            'artist' => trim($row->artist),
            'duration_seconds' => $row->duration > 0 ? $row->duration : null,
            'source' => $row->source,
            'is_standard' => false,
            'added_by_person_id' => $addedByPersonId,
            'created_at' => $row->created_at,
            'updated_at' => $row->updated_at,
        ])->save();

        $this->exactSongs["{$song->normalised_title}|{$song->normalised_artist}"] ??= $song;

        $near = Song::query()
            ->whereKeyNot($song->id)
            ->where(fn ($query) => $query->where('normalised_title', $title)->orWhere('normalised_artist', $artist))
            ->get()
            ->first(fn (Song $candidate): bool => $this->normaliser->compare($song->title, $song->artist, $candidate->title, $candidate->artist) === SongMatch::Near);

        // A merge whose songbook song is missing goes back on the review list.
        if ($near !== null && ($decision === null || $decision['decision'] === SongReviewDecision::Merge)) {
            $this->report->nearMatch($legacyTable, $row->id, $row->title, $row->artist, $song->id, $near->id, $near->title, $near->artist);
        }

        return $song;
    }

    /** A set's owner and when it was played, read once per set. */
    private function setFacts(int $setId): stdClass
    {
        return Set::query()->whereKey($setId)->toBase()->firstOrFail(['owner_person_id', 'played_at']);
    }

    /** The oldest songbook song that is an exact normalised match, if any. */
    private function exactSong(string $title, string $artist): ?Song
    {
        $normalisedTitle = $this->normaliser->title($title);
        $normalisedArtist = $this->normaliser->artist($artist);

        return $this->exactSongs["{$normalisedTitle}|{$normalisedArtist}"] ??= Song::query()
            ->where('normalised_title', $normalisedTitle)
            ->where('normalised_artist', $normalisedArtist)
            ->orderBy('id')
            ->first();
    }

    /**
     * The person for a hand-written name: the member with exactly that name (ignoring case), if
     * there is just one; otherwise a guest, one per name per jam (or per planned set).
     */
    private function writtenInPersonIdFor(int $setSongId, ?string $name): ?int
    {
        $name = trim((string) $name);

        if ($name === '') {
            return null;
        }

        $memberId = $this->memberIdsByName()[Str::lower($name)] ?? null;

        if ($memberId !== null) {
            $this->report->linkedToMember();

            return $memberId;
        }

        $set = SetSong::query()->findOrFail($setSongId)->set()->firstOrFail();
        $legacyTable = $set->jam_id !== null ? 'guest:jam:'.$set->jam_id : 'guest:set:'.$set->id;
        $legacyId = crc32(Str::lower($name));
        $personId = $this->map->find($legacyTable, $legacyId);

        if ($personId !== null) {
            return $personId;
        }

        $guest = new Person;
        $guest->forceFill(['name' => $name])->save();
        $this->map->remember($legacyTable, $legacyId, $guest);

        return $guest->id;
    }

    /** @return array<string, int> */
    private function memberIdsByName(): array
    {
        return $this->memberIds ??= Person::query()
            ->whereNotNull('user_id')
            ->whereNull('anonymised_at')
            ->get(['id', 'name'])
            ->groupBy(fn (Person $person): string => Str::lower(trim($person->name)))
            ->filter(fn ($people): bool => $people->count() === 1)
            ->map(fn ($people): int => $people->first()->id)
            ->all();
    }

    /**
     * The part for a v1 slot name. Matches a part's key or name ignoring case and spacing;
     * otherwise writes the part in, as a set owner would.
     */
    private function partIdFor(string $name): int
    {
        $lookup = $this->partLookup($name);

        if (isset($this->partIds[$lookup])) {
            return $this->partIds[$lookup];
        }

        $key = Str::slug($name, '_') ?: 'part';
        $uniqueKey = $key;

        for ($suffix = 2; Part::query()->where('key', $uniqueKey)->exists(); $suffix++) {
            $uniqueKey = $key.'_'.$suffix;
        }

        $part = new Part;
        $part->forceFill([
            'key' => $uniqueKey,
            'name' => trim($name),
            'position' => (int) Part::query()->max('position') + 1,
            'is_active' => true,
            'is_standard' => false,
        ])->save();
        $this->rememberPart($part, $name);

        return $part->id;
    }

    private function loadParts(): void
    {
        Part::query()->get()->each(fn (Part $part) => $this->rememberPart($part, $part->name));
    }

    private function rememberPart(Part $part, string $alsoKnownAs): void
    {
        foreach ([$part->key, $part->name, $alsoKnownAs] as $name) {
            $this->partIds[$this->partLookup($name)] = $part->id;
        }
    }

    private function partLookup(string $name): string
    {
        return Str::slug($name, '_');
    }
}
