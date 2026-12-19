<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Songbook\AnswerSuggestions;
use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\SayICanPlay;
use App\Actions\Songbook\SuggestStandard;
use App\Actions\Songbook\UpdateSong;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SongbookRequest;
use App\Http\Requests\Api\V1\SongPartsRequest;
use App\Http\Requests\Api\V1\UpdateSongRequest;
use App\Http\Resources\V1\SongbookSongResource;
use App\Http\Resources\V1\SongPageResource;
use App\Models\Song;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SongbookController extends Controller
{
    /**
     * The songbook: standards first, then A to Z. Tabs: all, standards, yours (songs you said you can
     * play) and, for admins, suggested (songs suggested as standards). `meta.counts` has each tab's
     * size; suggested is null for everyone but admins.
     */
    public function index(SongbookRequest $request, SongNormaliser $normaliser): AnonymousResourceCollection
    {
        $user = $request->user();
        $personId = $user->person?->id;
        $tab = $request->tab() === 'suggested' && ! $user->is_admin ? 'all' : $request->tab();
        $search = $request->search();

        $tabs = [
            'all' => fn (Builder $query): Builder => $query,
            'standards' => fn (Builder $query): Builder => $query->where('is_standard', true),
            'yours' => fn (Builder $query): Builder => $query->whereHas('capabilities', fn (Builder $capabilities) => $capabilities->where('person_id', $personId)),
            'suggested' => fn (Builder $query): Builder => $query->whereHas('standardSuggestions', fn (Builder $suggestions) => $suggestions->whereNull('answered_at')),
        ];

        $songs = $tabs[$tab](Song::query())
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $match) => $match
                ->where('normalised_title', 'like', '%'.$normaliser->title($search).'%')
                ->orWhere('normalised_artist', 'like', '%'.$normaliser->artist($search).'%')))
            ->withPlays()
            ->with([
                'capabilities' => fn ($capabilities) => $capabilities->where('person_id', $personId)->with('part'),
                ...($tab === 'suggested' ? ['standardSuggestions' => fn ($suggestions) => $suggestions->whereNull('answered_at')->with('person')] : []),
            ])
            ->orderByDesc('is_standard')
            ->orderBy('title')
            ->paginate(50)
            ->withQueryString();

        return SongbookSongResource::collection($songs)->additional(['meta' => ['counts' => [
            'all' => Song::query()->count(),
            'standards' => $tabs['standards'](Song::query())->count(),
            'yours' => $tabs['yours'](Song::query())->count(),
            'suggested' => $user->is_admin ? $tabs['suggested'](Song::query())->count() : null,
        ]]]);
    }

    /**
     * A song's page.
     */
    public function show(Song $song): SongPageResource
    {
        return new SongPageResource($song->load(['usualParts', 'addedBy']));
    }

    /**
     * Fixes the title or artist (whoever added the song, and admins). 422 if it would then be a
     * song already in the songbook.
     */
    public function update(UpdateSongRequest $request, Song $song, UpdateSong $updateSong): SongPageResource
    {
        $updateSong->handle($request->user(), $song, $request->validated());

        return $this->show($song);
    }

    /**
     * Sets the song's usual parts, in order: what a new set starts with.
     */
    public function usualParts(SongPartsRequest $request, Song $song, UpdateSong $updateSong): SongPageResource
    {
        $updateSong->usualParts($request->user(), $song, $request->partIds());

        return $this->show($song);
    }

    /**
     * "I can play this": the parts you can play on this song, from the parts listed on it. 422 for a
     * part that isn't listed (one you'd already said you play can still be taken off).
     */
    public function myParts(SongPartsRequest $request, Song $song, SayICanPlay $sayICanPlay): SongPageResource
    {
        $sayICanPlay->handle($request->user(), $song, $request->partIds());

        return $this->show($song);
    }

    /**
     * Marks the song as a standard (admins), answering its suggestions and telling who suggested it.
     */
    public function markStandard(Request $request, Song $song, MarkStandard $markStandard): SongPageResource
    {
        $markStandard->handle($request->user(), $song, true);

        return $this->show($song);
    }

    /**
     * Not a standard any more (admins). Soon after marking it (Undo), its suggestions reopen.
     */
    public function notStandard(Request $request, Song $song, MarkStandard $markStandard): SongPageResource
    {
        $markStandard->handle($request->user(), $song, false);

        return $this->show($song);
    }

    /**
     * "Suggest as a standard".
     */
    public function suggest(Request $request, Song $song, SuggestStandard $suggestStandard): SongPageResource
    {
        $suggestStandard->handle($request->user(), $song);

        return $this->show($song);
    }

    /**
     * Takes your suggestion back (also its Undo).
     */
    public function takeBackSuggestion(Request $request, Song $song, SuggestStandard $suggestStandard): SongPageResource
    {
        $suggestStandard->takeBack($request->user(), $song);

        return $this->show($song);
    }

    /**
     * "Not now" on a suggested standard (admins). Nobody is told.
     */
    public function notNow(Request $request, Song $song, AnswerSuggestions $answerSuggestions): SongPageResource
    {
        $answerSuggestions->notNow($request->user(), $song);

        return $this->show($song);
    }

    /**
     * Undo for "Not now": reopens the suggestions it just answered.
     */
    public function reopenSuggestions(Request $request, Song $song, AnswerSuggestions $answerSuggestions): SongPageResource
    {
        $answerSuggestions->reopen($request->user(), $song);

        return $this->show($song);
    }
}
