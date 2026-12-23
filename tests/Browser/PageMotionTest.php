<?php

use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Records the animations the browser runs while the app changes page, a frame after they start (the
 * page's own animations aren't in the list until then), so a test can say what moved. Only the
 * app's page changes carry a type; the test tool starts untyped ones of its own.
 */
const RECORD_PAGE_MOTION = <<<'JS'
    window.pageMotion = [];
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
        const transition = start(update);
        if (transition.types.size > 0) {
            transition.ready.then(() => requestAnimationFrame(() => {
                window.pageMotion.push(document.getAnimations().map((animation) => ({
                    part: animation.effect.pseudoElement,
                    moves: animation.effect.getKeyframes().map((frame) => frame.transform ?? '').join(' '),
                })));
            }));
        }

        return transition;
    };
    JS;

/**
 * What each part of the page change did: its transforms, keyed by the part that moved.
 *
 * @return Collection<string, string>
 */
function pageMotion(mixed $page): Collection
{
    for ($tries = 0; $tries < 20 && $page->script('window.pageMotion.length') === 0; $tries++) {
        usleep(100_000);
    }

    return collect($page->script('window.pageMotion[0]'))->groupBy('part')->map(fn ($animations): string => $animations->pluck('moves')->join(' '));
}

it('slides the whole screen straight across from a scrolled list, with the tab bar held still', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 12) as $week) {
        Jam::factory()->finished()->create(['name' => "Finished {$week}", 'starts_on' => now()->subWeeks($week)]);
    }

    $page = visit('/jams?finished=all')->on()->mobile()->assertSee('Finished 12');
    $page->script('window.scrollTo(0, document.body.scrollHeight)');
    $page->script(RECORD_PAGE_MOTION);
    $page->click('Finished 12')->assertSee('Nothing was written on this sheet.');

    $moves = pageMotion($page);

    expect($moves->get('::view-transition-new(root)'))->toContain('translate(24px)')
        ->and($moves->keys())->not->toContain('::view-transition-group(page)')
        ->and($moves->keys())->not->toContain('::view-transition-group(tab-bar)')
        ->and($moves->except('::view-transition-group(root)')->join(' '))->not->toContain('matrix');
});

it('lifts the new tab slightly as it fades in', function (): void {
    $this->actingAs(User::factory()->create());
    Jam::factory()->create(['name' => 'Friday jam']);

    $page = visit('/jams')->on()->mobile()->assertSee('Friday jam');
    $page->script(RECORD_PAGE_MOTION);
    $page->click('nav a[href="/sets"]:visible')->assertPathIs('/sets');

    $moves = pageMotion($page);

    expect($moves->get('::view-transition-new(root)'))->toContain('translateY(8px)')
        ->and($moves->keys())->not->toContain('::view-transition-group(tab-bar)');
});
