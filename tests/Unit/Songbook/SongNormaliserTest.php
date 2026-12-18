<?php

use App\Enums\SongMatch;
use App\Support\Songbook\SongNormaliser;

beforeEach(function (): void {
    $this->normaliser = new SongNormaliser;
});

it('strips version tags from titles', function (string $title, string $expected): void {
    expect($this->normaliser->title($title))->toBe($expected);
})->with([
    'remastered in brackets' => ['Enter Sandman (Remastered)', 'enter sandman'],
    'live at in brackets' => ['Enter Sandman (Live at Monsters of Rock 1992)', 'enter sandman'],
    'live at, v1 title' => ['Enter Sandman (Live at Download)', 'enter sandman'],
    'remastered year after a dash' => ['Bohemian Rhapsody - Remastered 2011', 'bohemian rhapsody'],
    'year remaster in brackets' => ['Paranoid (2012 Remaster)', 'paranoid'],
    'digitally remastered' => ['Dreams (Digitally Remastered)', 'dreams'],
    'radio edit' => ['Blue Monday - Radio Edit', 'blue monday'],
    'single version' => ['Superstition - Single Version', 'superstition'],
    'album version' => ['Creep (Album Version)', 'creep'],
    'mono' => ['Paint It Black (Mono)', 'paint it black'],
    'stereo version' => ['Come Together (Stereo Version)', 'come together'],
    'demo' => ['Black Hole Sun [Demo]', 'black hole sun'],
    'bonus track' => ['Disorder - Bonus Track', 'disorder'],
    'deluxe edition' => ['A Forest (Deluxe Edition)', 'a forest'],
    'edit' => ['Alive (Edit)', 'alive'],
    'live' => ['Back in Black (Live)', 'back in black'],
    'two tags' => ['Creep (Live) [Remastered]', 'creep'],
    'en dash' => ['Valerie – Live in London', 'valerie'],
]);

it('leaves titles alone when the brackets or dash are part of the name', function (string $title, string $expected): void {
    expect($this->normaliser->title($title))->toBe($expected);
})->with([
    'leading brackets' => ["(Don't Fear) The Reaper", 'dont fear the reaper'],
    'satisfaction' => ["(I Can't Get No) Satisfaction", 'i cant get no satisfaction'],
    'live as a word' => ['Live Forever', 'live forever'],
    'live and let die' => ['Live and Let Die', 'live and let die'],
    'live in brackets but not a tag' => ['Living (Live Wire)', 'living live wire'],
    'a named mix is its own version' => ['Smells Like Teen Spirit - Butch Vig Mix', 'smells like teen spirit butch vig mix'],
    'edit in the name' => ['Edit the World', 'edit the world'],
    'acoustic is its own song' => ['Layla (Acoustic)', 'layla acoustic'],
    'medley is its own song' => ['Abbey Road Medley', 'abbey road medley'],
]);

it('tidies case, punctuation, accents and a leading "the"', function (string $title, string $expected): void {
    expect($this->normaliser->title($title))->toBe($expected);
})->with([
    'case and spacing' => ['  BACK   in black ', 'back in black'],
    'apostrophes join' => ["Sweet Child O' Mine", 'sweet child o mine'],
    'curly apostrophe' => ['Don’t Stop Me Now', 'dont stop me now'],
    'punctuation becomes space' => ['Hey, Jude!', 'hey jude'],
    'accents' => ['Déjà Vu', 'deja vu'],
    'leading the' => ['The Chain', 'chain'],
    'the inside stays' => ['Smoke on the Water', 'smoke on the water'],
    'ampersand' => ['Rock & Roll', 'rock and roll'],
]);

it('drops featured artists from titles', function (string $title, string $expected): void {
    expect($this->normaliser->title($title))->toBe($expected);
})->with([
    'feat in brackets' => ['Valerie (feat. Amy Winehouse)', 'valerie'],
    'ft in square brackets' => ['Get Lucky [ft. Pharrell Williams]', 'get lucky'],
    'featuring then a tag' => ['Valerie (featuring Amy Winehouse) - Radio Edit', 'valerie'],
    'feat as part of a word stays' => ['Feather', 'feather'],
]);

it('normalises artists', function (string $artist, string $expected): void {
    expect($this->normaliser->artist($artist))->toBe($expected);
})->with([
    'leading the' => ['The Rolling Stones', 'rolling stones'],
    'ampersand' => ['Simon & Garfunkel', 'simon and garfunkel'],
    'and already' => ['Simon and Garfunkel', 'simon and garfunkel'],
    'feat' => ['Mark Ronson feat. Amy Winehouse', 'mark ronson'],
    'ft in brackets' => ['Daft Punk (ft. Pharrell Williams)', 'daft punk'],
    'featuring' => ['Santana featuring Rob Thomas', 'santana'],
    'accents' => ['Beyoncé', 'beyonce'],
    'dots' => ['R.E.M.', 'r e m'],
    'live stays in an artist' => ['Live', 'live'],
]);

it('keeps the title as written for the songbook, without tags or featured artists', function (string $title, string $expected): void {
    expect($this->normaliser->displayTitle($title))->toBe($expected);
})->with([
    'live at' => ['Enter Sandman (Live at Download)', 'Enter Sandman'],
    'remaster after a dash' => ['Bohemian Rhapsody - Remastered 2011', 'Bohemian Rhapsody'],
    'feat and a tag' => ['Valerie (feat. Amy Winehouse) - Radio Edit', 'Valerie'],
    'accents and punctuation stay' => ['Déjà Vu (Mono)', 'Déjà Vu'],
    'nothing to strip' => ["(Don't Fear) The Reaper", "(Don't Fear) The Reaper"],
    'spacing tidied' => ['  Back  in Black ', 'Back in Black'],
    'never empty' => ['(Live)', '(Live)'],
]);

it('treats tagged versions of the same song as an exact match', function (): void {
    expect($this->normaliser->compare('Enter Sandman', 'Metallica', 'Enter Sandman (Remastered)', 'Metallica'))
        ->toBe(SongMatch::Exact)
        ->and($this->normaliser->compare("Don't Stop Me Now", 'Queen', 'Dont Stop Me Now - Remastered 2011', 'queen'))
        ->toBe(SongMatch::Exact)
        ->and($this->normaliser->compare('Mrs. Robinson', 'Simon & Garfunkel', 'Mrs Robinson', 'Simon and Garfunkel'))
        ->toBe(SongMatch::Exact);
});

it('offers near matches for typos and nearly the same words', function (string $titleA, string $artistA, string $titleB, string $artistB): void {
    expect($this->normaliser->compare($titleA, $artistA, $titleB, $artistB))->toBe(SongMatch::Near);
})->with([
    'title typo' => ['Superstition', 'Stevie Wonder', 'Superstiton', 'Stevie Wonder'],
    'artist typo' => ['Valerie', 'Amy Winehouse', 'Valerie', 'Amy Winhouse'],
    'one extra word' => ['Sweet Home Alabama Song', 'Lynyrd Skynyrd', 'Sweet Home Alabama', 'Lynyrd Skynyrd'],
    'two typos in a long title' => ['Smells Like Teen Spirit', 'Nirvana', 'Smels Like Ten Spirit', 'Nirvana'],
]);

it('keeps different songs apart', function (string $titleA, string $artistA, string $titleB, string $artistB): void {
    expect($this->normaliser->compare($titleA, $artistA, $titleB, $artistB))->toBe(SongMatch::Different);
})->with([
    'different title' => ['Creep', 'Radiohead', 'Karma Police', 'Radiohead'],
    'same title, different artist' => ['Creep', 'Radiohead', 'Creep', 'TLC'],
    'short titles one letter apart' => ['Alive', 'Pearl Jam', 'Olive', 'Pearl Jam'],
    'acoustic is its own song' => ['Layla', 'Derek and the Dominos', 'Layla (Acoustic)', 'Eric Clapton'],
    'come together vs come over' => ['Come Together', 'The Beatles', 'Come Over', 'The Beatles'],
]);
