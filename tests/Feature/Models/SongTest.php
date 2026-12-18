<?php

use App\Models\Song;

it('keeps the normalised title and artist up to date', function (): void {
    $song = Song::factory()->create(['title' => 'Enter Sandman (Remastered)', 'artist' => 'Metallica']);

    expect($song->normalised_title)->toBe('enter sandman')
        ->and($song->normalised_artist)->toBe('metallica');

    $song->update(['title' => "(Don't Fear) The Reaper", 'artist' => 'Blue Öyster Cult']);

    expect($song->fresh())
        ->normalised_title->toBe('dont fear the reaper')
        ->normalised_artist->toBe('blue oyster cult');
});
