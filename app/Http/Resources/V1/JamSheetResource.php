<?php

namespace App\Http\Resources\V1;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Policies\JamPolicy;
use App\Support\RunningOrder;
use App\Support\Timings;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * A jam's sheet: when and where it is, who's hosting, your answer to "Are you going?" (and when
 * you checked in), who's here on the night, and its sets.
 *
 * @mixin Jam
 */
class JamSheetResource extends JsonResource
{
    /** How many people a going line unfolds to; the rest are on Who's going. */
    public const int GOING_UNFOLDED = 10;

    /**
     * @return array{id: int, version: int, name: string, starts_on: string, start_time: string|null, day_word: 'tonight'|'today', end_time: string|null, venue: VenueResource|null, display: DisplayResource|null, description: string|null, status: 'upcoming'|'in_session'|'finished', is_taking_names: bool, host: PersonResource|null, your_attendance: 'coming'|'maybe'|'not_coming'|null, your_arriving_at: string|null, your_check_in: string|null, abilities: array{set_attendance: bool, check_in: bool, check_in_others: bool, update: bool, delete: bool, start_set: bool, start_jam: bool, finish_jam: bool, reopen_jam: bool, move_on: bool, arrange: bool, aim: bool}, tonight: array{goes_live_at: string, now: array{set_id: int, set_song_id: int|null, since: string|null}|null, free_jam: array{name: string|null, since: string}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}|null, door: array{here: list<array{person: PersonResource, at: string}>, going: list<PersonResource>}|null, going: array{count: int, faces: list<PersonResource>}, sets: AnonymousResourceCollection<int, SheetSetResource>}
     */
    public function toArray(Request $request): array
    {
        $personId = $request->user()?->person?->id;
        $gate = Gate::forUser($request->user());
        $yours = $this->attendances->firstWhere('person_id', $personId);

        return [
            'id' => $this->id,
            'version' => $this->version,
            'name' => $this->name,
            'starts_on' => $this->starts_on->toDateString(),
            'start_time' => $this->startTimeForPeople(),
            'day_word' => $this->dayWord(),
            'end_time' => $this->endTimeForPeople(),
            'venue' => $this->venue ? new VenueResource($this->venue) : null,
            // Which display shows it (agreed 2026-12-26): only admins pick one, so only they see it.
            'display' => $request->user()?->is_admin && $this->display ? new DisplayResource($this->display) : null,
            'description' => $this->description,
            'status' => $this->status->value,
            'is_taking_names' => $this->is_taking_names,
            'host' => $this->host ? new PersonResource($this->host) : null,
            'your_attendance' => $yours?->status->value,
            'your_arriving_at' => $yours?->arrivingAtForPeople(),
            'your_check_in' => $this->timeOfDay($yours?->checked_in_at),
            'abilities' => [
                'set_attendance' => Gate::forUser($request->user())->allows('setAttendance', $this->resource),
                'check_in' => $request->user()?->person !== null && $gate->allows('checkIn', [$this->resource, $request->user()->person]),
                'check_in_others' => $gate->allows('checkInOthers', $this->resource),
                'write_in_guest' => $gate->allows('writeInGuest', $this->resource),
                'update' => Gate::forUser($request->user())->allows('update', $this->resource),
                'delete' => Gate::forUser($request->user())->allows('delete', $this->resource),
                'start_set' => Gate::forUser($request->user())->allows('start', [Set::class, $this->resource]),
                'start_jam' => $gate->allows('startJam', $this->resource),
                'finish_jam' => $gate->allows('finishJam', $this->resource),
                'reopen_jam' => $gate->allows('reopenJam', $this->resource),
                'move_on' => $gate->allows('moveOn', $this->resource),
                'arrange' => $gate->allows('arrange', $this->resource),
                'plan' => $gate->allows('plan', $this->resource),
                'aim' => $gate->allows('aim', $this->resource),
            ],
            'tonight' => $this->tonight(),
            'plan' => $this->plan($request),
            // Estimated times (agreed 2026-12-24); who's missing and when they said they'd come only for the host and admins.
            'timings' => Timings::for($this->resource, $request->user() !== null && app(JamPolicy::class)->hosts($request->user(), $this->resource)),
            'door' => $this->door($request),
            'going' => $this->going($personId),
            'answers' => $this->answers($request),
            'sets' => SheetSetResource::collection($this->sets),
        ];
    }

    /**
     * The night, on the jam's day and while it's in session: when it's due to start (and whether
     * that's passed, `is_due`, so the host is asked to start it), the song on now, and where each
     * set stands in the running order.
     *
     * @return array{goes_live_at: string, is_due: bool, now: array{set_id: int, set_song_id: int|null, since: string|null}|null, free_jam: array{name: string|null, since: string}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}|null
     */
    private function tonight(): ?array
    {
        $isTheDay = $this->status === JamStatus::Upcoming && RunningOrder::isTheDay($this->resource);

        if ($this->status !== JamStatus::InSession && ! $isTheDay) {
            return null;
        }

        return $this->night();
    }

    /**
     * The running order before the jam's day, for the host and admins only (user decision
     * 2027-01-01): the run sheet opens on any upcoming jam to plan the order. Members never see an
     * order before the night. Shaped like `tonight`, with nothing on stage.
     *
     * @return array{goes_live_at: string, is_due: bool, now: array{set_id: int, set_song_id: int|null, since: string|null}|null, free_jam: array{name: string|null, since: string}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}|null
     */
    private function plan(Request $request): ?array
    {
        if ($this->status !== JamStatus::Upcoming || RunningOrder::isTheDay($this->resource) || ! Gate::forUser($request->user())->allows('plan', $this->resource)) {
            return null;
        }

        return $this->night();
    }

    /**
     * @return array{goes_live_at: string, is_due: bool, now: array{set_id: int, set_song_id: int|null, since: string|null}|null, free_jam: array{name: string|null, since: string}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}
     */
    private function night(): array
    {

        // The set on stage, and the song on now in it (none once every song is ticked, agreed 2026-12-25).
        $onStage = RunningOrder::onStage($this->resource);
        $now = RunningOrder::now($this->resource);

        return [
            'goes_live_at' => RunningOrder::goesLiveAt($this->resource)->format('H:i'),
            'is_due' => ! RunningOrder::goesLiveAt($this->resource)->isFuture(),
            'now' => $onStage === null ? null : ['set_id' => $onStage->id, 'set_song_id' => $now?->id, 'since' => $this->on_stage_at?->toIso8601String()],
            // A free jam on stage (agreed 2026-12-24): only while no set is.
            'free_jam' => $onStage !== null || $this->free_jam_started_at === null ? null : [
                'name' => $this->free_jam_name,
                'since' => $this->free_jam_started_at->toIso8601String(),
            ],
            'sets' => RunningOrder::tonight($this->resource),
        ];
    }

    /**
     * Who's here, while check-in is open: who's checked in (with when) and who said they're going
     * but hasn't yet, you first, then by name.
     *
     * @return array{here: list<array{person: PersonResource, at: string}>, going: list<PersonResource>}|null
     */
    private function door(Request $request): ?array
    {
        if (! RunningOrder::isCheckInOpen($this->resource)) {
            return null;
        }

        $personId = $request->user()?->person?->id;
        $attendances = $this->attendances
            ->filter(fn (Attendance $attendance): bool => $attendance->person !== null && ! $attendance->person->isAnonymised() && ! $attendance->person->isHiddenFrom($request->user()))
            ->sortBy(fn (Attendance $attendance): array => [$attendance->person_id === $personId ? 0 : 1, mb_strtolower($attendance->person->name)])
            ->values();
        $person = fn (Attendance $attendance): PersonResource => new PersonResource($attendance->person);

        return [
            'here' => $attendances
                ->filter(fn (Attendance $attendance): bool => $attendance->checked_in_at !== null)
                ->map(fn (Attendance $attendance): array => ['person' => $person($attendance), 'at' => (string) $this->timeOfDay($attendance->checked_in_at)])
                ->values()
                ->all(),
            'going' => $attendances
                ->filter(fn (Attendance $attendance): bool => $attendance->checked_in_at === null && $attendance->status === AttendanceStatus::Coming)
                ->map($person)
                ->values()
                ->all(),
        ];
    }

    /**
     * Who said what, for the run sheet's People before check-in opens (user decision 2027-01-01):
     * everyone going and everyone who said maybe, by name. The host and admins only; Who's here
     * takes over once check-in opens.
     *
     * @return array{going: list<PersonResource>, maybe: list<PersonResource>}|null
     */
    private function answers(Request $request): ?array
    {
        if ($this->status !== JamStatus::Upcoming || RunningOrder::isCheckInOpen($this->resource) || ! Gate::forUser($request->user())->allows('plan', $this->resource)) {
            return null;
        }

        $people = fn (AttendanceStatus $status): array => PersonResource::collection($this->attendances
            ->filter(fn (Attendance $attendance): bool => $attendance->status === $status && $attendance->person !== null && ! $attendance->person->isAnonymised() && ! $attendance->person->isHiddenFrom($request->user()))
            ->sortBy(fn (Attendance $attendance): string => mb_strtolower($attendance->person->name))
            ->map(fn (Attendance $attendance): Person => $attendance->person)
            ->values())->resolve();

        return [
            /** @var list<PersonResource> Everyone going, by name. */
            'going' => $people(AttendanceStatus::Coming),
            /** @var list<PersonResource> Everyone who said maybe, by name. */
            'maybe' => $people(AttendanceStatus::Maybe),
        ];
    }

    /**
     * How many said they're going (you included), and the first of the others A–Z, for the faces
     * beside the count and the list they unfold to.
     *
     * @return array{count: int, people: list<array{person: PersonResource, arriving_at: string|null}>}
     */
    private function going(?int $personId): array
    {
        return self::goingFrom($this->attendances, $personId);
    }

    /**
     * The same for any jam's attendances (with their people), as Home's next jam card shows it.
     *
     * @param  iterable<int, Attendance>  $attendances
     * @return array{count: int, people: list<array{person: PersonResource, arriving_at: string|null}>}
     */
    public static function goingFrom(iterable $attendances, ?int $personId): array
    {
        // A hidden account isn't counted or shown, except to admins (agreed 2026-12-28); you always count yourself.
        $coming = collect($attendances)->filter(fn (Attendance $attendance): bool => $attendance->status === AttendanceStatus::Coming
            && ($attendance->person_id === $personId || $attendance->person === null || ! $attendance->person->isHiddenFrom(auth()->user())));

        return [
            'count' => $coming->count(),
            // Ten of the others unfold in place under you (agreed 2026-12-28, mock-up https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5).
            'people' => $coming
                ->filter(fn (Attendance $attendance): bool => $attendance->person_id !== $personId && $attendance->person !== null && ! $attendance->person->isAnonymised())
                ->sortBy(fn (Attendance $attendance): string => mb_strtolower($attendance->person->name))
                ->take(self::GOING_UNFOLDED)
                ->map(fn (Attendance $attendance): array => [
                    'person' => new PersonResource($attendance->person),
                    'arriving_at' => $attendance->arrivingAtForPeople(),
                ])
                ->values()
                ->all(),
        ];
    }

    /** A time as the jam's clock shows it, e.g. "19:46". */
    private function timeOfDay(?CarbonInterface $time): ?string
    {
        return $time?->copy()->setTimezone((string) config('app.jam_timezone'))->format('H:i');
    }
}
