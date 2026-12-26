<?php

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Enums\SongReviewDecision;
use App\Import\ImportReport;
use App\Import\LegacyImporter;
use App\Import\SongDecisions;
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
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\LegacyDatabase;

beforeEach(function (): void {
    LegacyDatabase::create();
});

function importV1(bool $isDryRun = false): ImportReport
{
    return app(LegacyImporter::class)->run($isDryRun);
}

function importedId(string $legacyTable, int $legacyId): ?int
{
    $id = DB::table('legacy_imports')->where('legacy_table', $legacyTable)->where('legacy_id', $legacyId)->value('model_id');

    return $id === null ? null : (int) $id;
}

describe('people', function (): void {
    it('brings accounts across with their password hashes untouched', function (): void {
        $hash = password_hash('band-practice', PASSWORD_BCRYPT);
        $v1Id = LegacyDatabase::user(['name' => 'Priya', 'email' => 'priya@example.com', 'password' => $hash, 'is_admin' => true]);

        importV1();

        $person = Person::query()->findOrFail(importedId('users', $v1Id));
        expect($person->name)->toBe('Priya')
            ->and($person->user->email)->toBe('priya@example.com')
            ->and($person->user->getRawOriginal('password'))->toBe($hash)
            ->and(Hash::check('band-practice', $person->user->password))->toBeTrue()
            ->and($person->user->is_admin)->toBeTrue()
            ->and($person->user->email_verified_at)->not->toBeNull();
    });

    it('keeps people who deleted their account as a former member with no login', function (): void {
        $v1Id = LegacyDatabase::user(['name' => 'Gone', 'email' => 'gone@example.com', 'is_deleted_account' => true, 'deleted_account_at' => '2025-03-01 12:00:00']);

        importV1();

        $person = Person::query()->findOrFail(importedId('users', $v1Id));
        expect($person->name)->toBe(Person::FORMER_MEMBER_NAME)
            ->and($person->isAnonymised())->toBeTrue()
            ->and($person->user)->toBeNull()
            ->and(User::query()->where('email', 'gone@example.com')->exists())->toBeFalse();
    });

    it('reuses an account that is already in v2 with the same email', function (): void {
        $existing = User::factory()->create(['email' => 'host@example.com']);
        $v1Id = LegacyDatabase::user(['email' => 'HOST@example.com', 'is_admin' => true]);

        importV1();

        expect(importedId('users', $v1Id))->toBe($existing->person->id)
            ->and(User::query()->where('email', 'like', 'host@%')->count())->toBe(1)
            ->and($existing->fresh()->is_admin)->toBeTrue();
    });

    it('turns the parts people said they can cover into the parts they play', function (): void {
        $v1Id = LegacyDatabase::user(['slot_coverage' => json_encode(['Bass' => 'can', 'Drums' => 'wont_cover', 'Lead Guitar' => 'can'])]);

        importV1();

        expect(Person::query()->findOrFail(importedId('users', $v1Id))->parts()->pluck('key')->sort()->values()->all())
            ->toBe(['bass', 'lead_guitar']);
    });

    it('brings over bios and "Hide me from the directory" (agreed 2026-12-26)', function (): void {
        $shown = LegacyDatabase::user(['bio' => " Keys and vocals. \n"]);
        $hidden = LegacyDatabase::user(['hide_from_directory' => true]);

        importV1();

        expect(Person::query()->findOrFail(importedId('users', $shown)))
            ->bio->toBe('Keys and vocals.')
            ->show_in_people->toBeTrue()
            ->and(Person::query()->findOrFail(importedId('users', $hidden)))
            ->bio->toBeNull()
            ->show_in_people->toBeFalse();
    });

    it('reports social logins, which v2 does not have yet', function (): void {
        $userId = LegacyDatabase::user();
        LegacyDatabase::insert('social_accounts', ['user_id' => $userId, 'provider' => 'google', 'provider_id' => '123']);

        $report = importV1();

        expect($report->for('social_accounts'))->toMatchArray(['read' => 1, 'imported' => 0, 'skipped' => 1]);
    });
});

describe('parts', function (): void {
    it('matches v1 slot types to standard parts by key and adds the rest as standard', function (): void {
        $bass = LegacyDatabase::insert('slot_types', ['key' => 'bass', 'name' => 'Bass guitar', 'sort_order' => 4]);
        $sax = LegacyDatabase::insert('slot_types', ['key' => 'sax', 'name' => 'Sax', 'sort_order' => 7]);
        LegacyDatabase::insert('slot_type_conflicts', ['slot_type_id' => $bass, 'conflicting_slot_type_id' => $sax]);

        importV1();

        $bassPart = Part::query()->where('key', 'bass')->sole();
        expect(importedId('slot_types', $bass))->toBe($bassPart->id)
            ->and($bassPart->name)->toBe('Bass')
            ->and(Part::query()->where('key', 'sax')->sole())->is_standard->toBeTrue()->position->toBe(7)
            ->and($bassPart->conflicts()->pluck('key')->all())->toBe(['sax']);
    });

    it('writes in a part for a slot name no part has', function (): void {
        $owner = LegacyDatabase::user();
        $song = LegacyDatabase::song(LegacyDatabase::set($owner, LegacyDatabase::jam()), 'Valerie', 'Amy Winehouse');
        $vox = LegacyDatabase::slot($song, 'Vocals');
        $horns = LegacyDatabase::slot($song, 'Horn section');

        importV1();

        expect(Slot::query()->findOrFail(importedId('slots', $vox))->part->key)->toBe('vocals')
            ->and(Slot::query()->findOrFail(importedId('slots', $horns))->part)
            ->key->toBe('horn_section')
            ->name->toBe('Horn section')
            ->is_standard->toBeFalse();
    });
});

describe('jams and sets', function (): void {
    it('brings jams across in the right state and skips deleted ones', function (): void {
        $host = LegacyDatabase::user();
        $upcoming = LegacyDatabase::jam(['name' => 'Next week', 'date' => '2027-01-07', 'description' => 'Back room']);
        $live = LegacyDatabase::jam(['is_live' => true, 'jam_manager_id' => $host]);
        $closed = LegacyDatabase::jam(['is_closed' => true]);
        $archived = LegacyDatabase::jam(['is_archived' => true]);
        $deleted = LegacyDatabase::jam(['deleted_at' => '2025-02-01 10:00:00']);

        $report = importV1();

        expect(Jam::query()->findOrFail(importedId('jam_sessions', $upcoming)))
            ->name->toBe('Next week')
            ->starts_on->toDateString()->toBe('2027-01-07')
            ->description->toBe('Back room')
            ->status->toBe(JamStatus::Upcoming)
            ->is_taking_names->toBeTrue()
            ->and(Jam::query()->findOrFail(importedId('jam_sessions', $live)))
            ->status->toBe(JamStatus::InSession)
            ->host_person_id->toBe(importedId('users', $host))
            ->and(Jam::query()->findOrFail(importedId('jam_sessions', $closed)))
            ->status->toBe(JamStatus::Finished)
            ->is_taking_names->toBeFalse()
            ->and(Jam::query()->findOrFail(importedId('jam_sessions', $archived))->status)->toBe(JamStatus::Finished)
            ->and(importedId('jam_sessions', $deleted))->toBeNull()
            ->and($report->for('jam_sessions'))->toMatchArray(['read' => 5, 'imported' => 4, 'skipped' => 1]);
    });

    it('brings sets across with their settings and collaborators', function (): void {
        $owner = LegacyDatabase::user();
        $friend = LegacyDatabase::user();
        $jam = LegacyDatabase::jam();
        $v1Set = LegacyDatabase::set($owner, $jam, [
            'name' => 'Heavy hour',
            'position' => 2,
            'signups_open' => false,
            'free_for_all' => true,
            'song_requests' => false,
            'performed' => true,
            'collaborator_ids' => json_encode([$friend, $owner]),
        ]);
        $planned = LegacyDatabase::set($owner, null, ['name' => 'Seventies']);
        $deleted = LegacyDatabase::set($owner, $jam, ['deleted_at' => '2025-02-01 10:00:00']);

        importV1();

        $set = Set::query()->findOrFail(importedId('sets', $v1Set));
        expect($set)
            ->jam_id->toBe(importedId('jam_sessions', $jam))
            ->owner_person_id->toBe(importedId('users', $owner))
            ->name->toBe('Heavy hour')
            ->position->toBe(2)
            ->is_taking_names->toBeFalse()
            ->anyone_can_take->toBeTrue()
            ->takes_song_asks->toBeFalse()
            ->played_at->not->toBeNull()
            ->and($set->collaborators()->pluck('people.id')->all())->toBe([importedId('users', $friend)])
            ->and(Set::query()->findOrFail(importedId('sets', $planned))->isPlanned())->toBeTrue()
            ->and(importedId('sets', $deleted))->toBeNull();
    });
});

describe('songs', function (): void {
    it('counts the songs on a set v1 marked performed as played, and no others', function (): void {
        $owner = LegacyDatabase::user();
        $jam = LegacyDatabase::jam();
        $played = LegacyDatabase::song(LegacyDatabase::set($owner, $jam, ['performed' => true]), 'Valerie', 'Amy Winehouse');
        $notPlayed = LegacyDatabase::song(LegacyDatabase::set($owner, $jam, ['name' => 'Late one']), 'Rehab', 'Amy Winehouse');

        importV1();

        expect(SetSong::query()->findOrFail(importedId('songs', $played))->played_at)->not->toBeNull()
            ->and(SetSong::query()->findOrFail(importedId('songs', $notPlayed))->played_at)->toBeNull();
    });

    it('points every per-set copy of a song at one songbook song with a clean title', function (): void {
        $owner = LegacyDatabase::user();
        $jam = LegacyDatabase::jam();
        $first = LegacyDatabase::song(LegacyDatabase::set($owner, $jam), 'Enter Sandman (Live at Download)', 'Metallica', ['duration' => 331, 'source' => 'deezer']);
        $second = LegacyDatabase::song(LegacyDatabase::set($owner, $jam, ['name' => 'Heavy hour']), 'enter sandman', 'Metallica', ['position' => 3, 'notes' => 'Drop D']);

        importV1();

        $setSong = SetSong::query()->findOrFail(importedId('songs', $second));
        expect(Song::query()->count())->toBe(1)
            ->and(SetSong::query()->findOrFail(importedId('songs', $first))->song_id)->toBe($setSong->song_id)
            ->and($setSong)->position->toBe(3)->notes->toBe('Drop D')
            ->and($setSong->song)
            ->title->toBe('Enter Sandman')
            ->duration_seconds->toBe(331)
            ->source->toBe('deezer')
            ->added_by_person_id->toBe(importedId('users', $owner));
    });

    it('links set songs to the standards they came from', function (): void {
        $owner = LegacyDatabase::user();
        $fan = LegacyDatabase::user();
        $standard = LegacyDatabase::insert('jam_standard_songs', ['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'created_by_user_id' => $owner]);
        $retired = LegacyDatabase::insert('jam_standard_songs', ['title' => 'Creep', 'artist' => 'Radiohead', 'is_active' => false]);
        LegacyDatabase::insert('jam_standard_slots', ['jam_standard_song_id' => $standard, 'name' => 'Keys', 'position' => 2]);
        LegacyDatabase::insert('jam_standard_slots', ['jam_standard_song_id' => $standard, 'name' => 'Vocals', 'position' => 1]);
        LegacyDatabase::insert('jam_standard_user_slots', ['jam_standard_song_id' => $standard, 'user_id' => $fan, 'slot_name' => 'Keys']);
        $copy = LegacyDatabase::song(LegacyDatabase::set($owner, LegacyDatabase::jam()), 'Superstition', 'Stevie Wonder', ['jam_standard_song_id' => $standard]);

        importV1();

        $song = Song::query()->findOrFail(importedId('jam_standard_songs', $standard));
        expect($song->is_standard)->toBeTrue()
            ->and($song->usualParts()->pluck('key')->all())->toBe(['vocals', 'keys'])
            ->and(SetSong::query()->findOrFail(importedId('songs', $copy))->song_id)->toBe($song->id)
            ->and(Capability::query()->sole())
            ->person_id->toBe(importedId('users', $fan))
            ->song_id->toBe($song->id)
            ->and(Song::query()->findOrFail(importedId('jam_standard_songs', $retired))->is_standard)->toBeFalse();
    });

    it('keeps near matches separate and lists them for review', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::song($set, 'Superstition', 'Stevie Wonder');
        $typo = LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');

        $report = importV1();

        expect(Song::query()->count())->toBe(2)
            ->and($report->review())->toHaveCount(1)
            ->and($report->review()[0])->toMatchArray(['legacy_table' => 'songs', 'legacy_id' => $typo, 'title' => 'Superstiton', 'near_title' => 'Superstition']);
    });

    it('merges a near match into the songbook song when that was decided', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::song($set, 'Superstition', 'Stevie Wonder');
        $typo = LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');
        app(SongDecisions::class)->decide('Superstiton', 'Stevie Wonder', SongReviewDecision::Merge, 'Superstition', 'Stevie Wonder');

        $report = importV1();

        expect(Song::query()->sole()->title)->toBe('Superstition')
            ->and(SetSong::query()->findOrFail(importedId('songs', $typo))->song->title)->toBe('Superstition')
            ->and($report->review())->toBeEmpty();
    });

    it('stops listing a near match once it was decided to keep it separate', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::song($set, 'Superstition', 'Stevie Wonder');
        LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');
        app(SongDecisions::class)->decide('Superstiton', 'Stevie Wonder', SongReviewDecision::KeepSeparate);

        $report = importV1();

        expect(Song::query()->count())->toBe(2)
            ->and($report->review())->toBeEmpty();
    });

    it('imports a song with its fixed title, which can then match exactly', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        $typo = LegacyDatabase::song($set, 'Mr Brightsde', 'The Killers');
        $alone = LegacyDatabase::song($set, 'Valerei', 'Amy Winehouse');
        app(SongDecisions::class)->decide('Mr Brightsde', 'The Killers', SongReviewDecision::FixTitle, 'Mr. Brightside', 'The Killers');
        app(SongDecisions::class)->decide('Valerei', 'Amy Winehouse', SongReviewDecision::FixTitle, 'Valerie', 'Amy Winehouse');
        LegacyDatabase::song($set, 'Mr. Brightside', 'Killers');

        importV1();

        expect(SetSong::query()->findOrFail(importedId('songs', $typo))->song->title)->toBe('Mr. Brightside')
            ->and(SetSong::query()->findOrFail(importedId('songs', $alone))->song->title)->toBe('Valerie')
            ->and(Song::query()->count())->toBe(2);
    });

    it('lists a decided merge again when the songbook song is missing', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::song($set, 'Superstition', 'Stevie Wonder');
        LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');
        app(SongDecisions::class)->decide('Superstiton', 'Stevie Wonder', SongReviewDecision::Merge, 'Superstitious', 'Stevie Wonder');

        expect(importV1()->review())->toHaveCount(1);
    });

    it('asks about each near match with --review and saves the answers without importing', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::song($set, 'Superstition', 'Stevie Wonder');
        LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');
        LegacyDatabase::song($set, 'Superstiton', 'Stevie Wonder');
        LegacyDatabase::song($set, 'Valerie', 'Amy Winehouse');
        LegacyDatabase::song($set, 'Valeri', 'Amy Winehouse');

        $this->artisan('app:import-v1', ['--review' => true])
            ->expectsChoice('Is this the same song?', 'merge', [
                'merge' => 'Same song: use Superstition – Stevie Wonder',
                'separate' => 'Different song: keep it separate',
                'fix-title' => 'Fix the title or artist',
                'later' => 'Decide later',
            ])
            ->expectsChoice('Is this the same song?', 'later', [
                'merge' => 'Same song: use Valerie – Amy Winehouse',
                'separate' => 'Different song: keep it separate',
                'fix-title' => 'Fix the title or artist',
                'later' => 'Decide later',
            ])
            ->expectsOutputToContain('Saved 1 decisions')
            ->assertSuccessful();

        expect(Song::query()->count())->toBe(0)
            ->and(app(SongDecisions::class)->for('Superstiton', 'Stevie Wonder'))
            ->toBe(['decision' => SongReviewDecision::Merge, 'title' => 'Superstition', 'artist' => 'Stevie Wonder'])
            ->and(app(SongDecisions::class)->for('Valeri', 'Amy Winehouse'))->toBeNull();
    });
});

describe('slots and attendance', function (): void {
    it('brings slots across with people, guests and gaps', function (): void {
        $owner = LegacyDatabase::user();
        $player = LegacyDatabase::user();
        $jam = LegacyDatabase::jam();
        $set = LegacyDatabase::set($owner, $jam);
        $valerie = LegacyDatabase::song($set, 'Valerie', 'Amy Winehouse');
        $creep = LegacyDatabase::song($set, 'Creep', 'Radiohead');
        $taken = LegacyDatabase::slot($valerie, 'Bass', ['user_id' => $player, 'position' => 3]);
        $guest = LegacyDatabase::slot($valerie, 'Vocals', ['manual_performer_name' => 'Big Steve']);
        $sameGuest = LegacyDatabase::slot($creep, 'Vocals', ['manual_performer_name' => ' big steve ']);
        $free = LegacyDatabase::slot($valerie, 'Drums');
        $singsToo = LegacyDatabase::slot($valerie, 'Vocals', ['user_id' => $player]);
        $twice = LegacyDatabase::slot($valerie, 'Bass', ['user_id' => $player]);

        $report = importV1();

        $guestSlot = Slot::query()->findOrFail(importedId('slots', $guest));
        expect(Slot::query()->findOrFail(importedId('slots', $taken)))
            ->person_id->toBe(importedId('users', $player))
            ->position->toBe(3)
            ->and($guestSlot->person->name)->toBe('Big Steve')
            ->and($guestSlot->person->isGuest())->toBeTrue()
            ->and(Slot::query()->findOrFail(importedId('slots', $sameGuest))->person_id)->toBe($guestSlot->person_id)
            ->and(Slot::query()->findOrFail(importedId('slots', $free))->isFree())->toBeTrue()
            ->and(Slot::query()->findOrFail(importedId('slots', $singsToo))->person_id)->toBe(importedId('users', $player))
            ->and(Slot::query()->findOrFail(importedId('slots', $twice))->isFree())->toBeTrue()
            ->and($report->skipped())->toContain(['table' => 'slots', 'id' => $twice, 'reason' => 'The same person is already down for this part on this song; imported as a free slot.']);
    });

    it('gives a hand-written name to the one member with that name', function (): void {
        $owner = LegacyDatabase::user();
        $priya = LegacyDatabase::user(['name' => 'Priya Shah']);
        LegacyDatabase::user(['name' => 'Sam Jones']);
        LegacyDatabase::user(['name' => 'Sam Jones', 'email' => 'other-sam@example.com']);
        $valerie = LegacyDatabase::song(LegacyDatabase::set($owner, LegacyDatabase::jam()), 'Valerie', 'Amy Winehouse');
        $member = LegacyDatabase::slot($valerie, 'Vocals', ['manual_performer_name' => ' priya shah ']);
        $firstNameOnly = LegacyDatabase::slot($valerie, 'Bass', ['manual_performer_name' => 'Priya']);
        $twoMembers = LegacyDatabase::slot($valerie, 'Drums', ['manual_performer_name' => 'Sam Jones']);

        $report = importV1();

        expect(Slot::query()->findOrFail(importedId('slots', $member))->person_id)->toBe(importedId('users', $priya))
            ->and(Slot::query()->findOrFail(importedId('slots', $firstNameOnly))->person->isGuest())->toBeTrue()
            ->and(Slot::query()->findOrFail(importedId('slots', $twoMembers))->person->isGuest())->toBeTrue()
            ->and($report->linkedToMemberCount())->toBe(1);
    });

    it('brings attendance and check-ins across as one record per person per jam', function (): void {
        $jam = LegacyDatabase::jam();
        $going = LegacyDatabase::user();
        $maybe = LegacyDatabase::user();
        $notGoing = LegacyDatabase::user();
        $walkIn = LegacyDatabase::user();
        LegacyDatabase::insert('jam_session_attendances', ['jam_session_id' => $jam, 'user_id' => $going, 'status' => 'going']);
        LegacyDatabase::insert('jam_session_attendances', ['jam_session_id' => $jam, 'user_id' => $maybe, 'status' => 'maybe']);
        LegacyDatabase::insert('jam_session_attendances', ['jam_session_id' => $jam, 'user_id' => $notGoing, 'status' => 'not_going']);
        LegacyDatabase::insert('jam_session_sign_ins', ['jam_session_id' => $jam, 'user_id' => $going, 'signed_in_at' => '2025-06-05 19:45:00']);
        LegacyDatabase::insert('jam_session_sign_ins', ['jam_session_id' => $jam, 'user_id' => $walkIn, 'signed_in_at' => '2025-06-05 20:10:00']);

        importV1();

        $attendance = fn (int $userId): Attendance => Attendance::query()->where('person_id', importedId('users', $userId))->sole();
        expect(Attendance::query()->count())->toBe(4)
            ->and($attendance($going))->status->toBe(AttendanceStatus::Coming)->checked_in_at->toDateTimeString()->toBe('2025-06-05 19:45:00')
            ->and($attendance($maybe)->status)->toBe(AttendanceStatus::Maybe)
            ->and($attendance($notGoing)->status)->toBe(AttendanceStatus::NotComing)
            ->and($attendance($walkIn))->status->toBe(AttendanceStatus::Coming)->checked_in_at->not->toBeNull();
    });
});

describe('running the import', function (): void {
    it('writes nothing on a dry run but reports what it would do', function (): void {
        $owner = LegacyDatabase::user();
        LegacyDatabase::slot(LegacyDatabase::song(LegacyDatabase::set($owner, LegacyDatabase::jam()), 'Valerie', 'Amy Winehouse'), 'Bass');
        $peopleBefore = Person::query()->count();

        $report = importV1(isDryRun: true);

        expect($report->isDryRun)->toBeTrue()
            ->and($report->for('users')['imported'])->toBe(1)
            ->and($report->for('slots')['imported'])->toBe(1)
            ->and(Person::query()->count())->toBe($peopleBefore)
            ->and(Song::query()->count())->toBe(0)
            ->and(DB::table('legacy_imports')->count())->toBe(0);
    });

    it('lists every v1 table in the report, even empty ones', function (): void {
        $report = importV1(isDryRun: true);

        expect(array_keys($report->tables()))->toContain('users', 'jam_standard_songs', 'slots', 'jam_session_sign_ins')
            ->and($report->for('jam_standard_songs'))->toBe(['read' => 0, 'imported' => 0, 'already' => 0, 'skipped' => 0]);
    });

    it('can be run again without duplicating anything, picking up new rows', function (): void {
        $owner = LegacyDatabase::user();
        $set = LegacyDatabase::set($owner, LegacyDatabase::jam());
        LegacyDatabase::slot(LegacyDatabase::song($set, 'Valerie', 'Amy Winehouse'), 'Vocals', ['manual_performer_name' => 'Big Steve']);
        importV1();
        $counts = fn (): array => [Person::query()->count(), Song::query()->count(), SetSong::query()->count(), Slot::query()->count()];
        $before = $counts();

        $again = importV1();

        expect($counts())->toBe($before)
            ->and($again->for('slots'))->toMatchArray(['already' => 1, 'imported' => 0])
            ->and($again->for('users'))->toMatchArray(['already' => 1, 'imported' => 0]);

        LegacyDatabase::slot(LegacyDatabase::song($set, 'Creep', 'Radiohead'), 'Vocals', ['manual_performer_name' => 'Big Steve']);
        importV1();

        expect(Slot::query()->count())->toBe($before[3] + 1)
            ->and(Person::query()->count())->toBe($before[0]);
    });

    it('never writes to the v1 database', function (): void {
        LegacyDatabase::user();

        importV1();

        expect(fn () => DB::connection('legacy')->table('users')->insert(['name' => 'x', 'email' => 'x@example.com']))
            ->toThrow(QueryException::class);
    });

    it('reports a dry run from the command', function (): void {
        LegacyDatabase::user(['name' => 'Priya']);

        $this->artisan('app:import-v1', ['--dry-run' => true])
            ->expectsOutputToContain('Dry run: nothing was written.')
            ->assertSuccessful();

        expect(Person::query()->where('name', 'Priya')->exists())->toBeFalse();
    });

    it('asks before importing for real', function (): void {
        LegacyDatabase::user(['name' => 'Priya']);

        $this->artisan('app:import-v1')
            ->expectsConfirmation('Import v1 data into this database?', 'no')
            ->assertSuccessful();

        expect(Person::query()->where('name', 'Priya')->exists())->toBeFalse();

        $this->artisan('app:import-v1', ['--force' => true])->assertSuccessful();

        expect(Person::query()->where('name', 'Priya')->exists())->toBeTrue();
    });
});
