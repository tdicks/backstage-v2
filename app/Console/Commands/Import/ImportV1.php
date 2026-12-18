<?php

namespace App\Console\Commands\Import;

use App\Enums\SongReviewDecision;
use App\Import\ImportReport;
use App\Import\LegacyImporter;
use App\Import\SongDecisions;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

use function Laravel\Prompts\select;
use function Laravel\Prompts\text;

#[Signature('app:import-v1 {--dry-run : Report what would be imported, writing nothing} {--force : Import without asking first} {--review : Dry run, then decide each songbook review row; decisions are reused on every later run}')]
#[Description("Import v1's data from the read-only legacy database. Safe to re-run.")]
class ImportV1 extends Command
{
    /** How many songbook review rows to print; the rest are counted. */
    private const int REVIEW_ROWS_SHOWN = 50;

    public function handle(LegacyImporter $importer, SongDecisions $decisions): int
    {
        if ($this->option('review')) {
            return $this->review($importer->run(isDryRun: true), $decisions);
        }

        $isDryRun = (bool) $this->option('dry-run');

        if (! $isDryRun && ! $this->option('force') && ! $this->confirm('Import v1 data into this database?')) {
            $this->components->info('Nothing imported.');

            return self::SUCCESS;
        }

        $report = $importer->run($isDryRun);
        $this->printReport($report);

        $this->components->info($isDryRun ? 'Dry run: nothing was written.' : 'Import finished.');

        return self::SUCCESS;
    }

    /** Asks about each near match from a dry run and saves the answers. */
    private function review(ImportReport $report, SongDecisions $decisions): int
    {
        $rows = collect($report->review())->unique(fn (array $row): string => mb_strtolower($row['title'].'|'.$row['artist']));

        if ($rows->isEmpty()) {
            $this->components->info('Nothing to review: no v1 song looks like a different songbook song.');

            return self::SUCCESS;
        }

        $saved = 0;

        foreach ($rows->values() as $index => $row) {
            $this->newLine();
            $this->line(sprintf('<options=bold>%d of %d</>  v1: %s – %s', $index + 1, $rows->count(), $row['title'], $row['artist']));
            $this->line(sprintf('        Songbook: %s – %s', $row['near_title'], $row['near_artist']));

            $answer = select(
                label: 'Is this the same song?',
                options: [
                    SongReviewDecision::Merge->value => "Same song: use {$row['near_title']} – {$row['near_artist']}",
                    SongReviewDecision::KeepSeparate->value => 'Different song: keep it separate',
                    SongReviewDecision::FixTitle->value => 'Fix the title or artist',
                    'later' => 'Decide later',
                ],
            );

            if ($answer === 'later') {
                continue;
            }

            $decision = SongReviewDecision::from($answer);

            match ($decision) {
                SongReviewDecision::Merge => $decisions->decide($row['title'], $row['artist'], $decision, $row['near_title'], $row['near_artist']),
                SongReviewDecision::KeepSeparate => $decisions->decide($row['title'], $row['artist'], $decision),
                SongReviewDecision::FixTitle => $decisions->decide(
                    $row['title'],
                    $row['artist'],
                    $decision,
                    text(label: 'Title', default: $row['title'], required: true),
                    text(label: 'Artist', default: $row['artist'], required: true),
                ),
            };

            $saved++;
        }

        $this->newLine();
        $this->components->info("Saved {$saved} decisions. They apply on every import run from now on; nothing was imported.");

        return self::SUCCESS;
    }

    private function printReport(ImportReport $report): void
    {
        $this->table(
            ['v1 table', 'Read', 'Imported', 'Already imported', 'Skipped'],
            collect($report->tables())->map(fn (array $counts, string $table): array => [$table, ...array_values($counts)])->values()->all(),
        );

        if ($report->linkedToMemberCount() > 0) {
            $this->newLine();
            $this->components->twoColumnDetail('Hand-written names given to the member with that name', (string) $report->linkedToMemberCount().' slots');
        }

        $reasons = collect($report->skipped())
            ->countBy(fn (array $skip): string => $skip['table'].': '.$skip['reason'])
            ->sortDesc();

        if ($reasons->isNotEmpty()) {
            $this->newLine();
            $this->components->twoColumnDetail('<fg=yellow>Skipped</>', 'Rows');
            $reasons->each(fn (int $count, string $reason) => $this->components->twoColumnDetail($reason, (string) $count));
        }

        $review = collect($report->review());

        if ($review->isNotEmpty()) {
            $this->newLine();
            $this->components->warn("Songbook review: {$review->count()} new songs look like songs already in the songbook. They were kept separate. Run with --review to decide them.");
            $this->table(
                ['v1 row', 'Imported as', 'Looks like'],
                $review->take(self::REVIEW_ROWS_SHOWN)->map(fn (array $row): array => [
                    $row['legacy_table'].' #'.$row['legacy_id'],
                    "{$row['title']} – {$row['artist']} (song {$row['song_id']})",
                    "{$row['near_title']} – {$row['near_artist']} (song {$row['near_song_id']})",
                ])->all(),
            );

            if ($review->count() > self::REVIEW_ROWS_SHOWN) {
                $this->line('…and '.($review->count() - self::REVIEW_ROWS_SHOWN).' more.');
            }
        }
    }
}
