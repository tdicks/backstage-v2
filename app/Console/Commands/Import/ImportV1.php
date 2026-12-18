<?php

namespace App\Console\Commands\Import;

use App\Import\ImportReport;
use App\Import\LegacyImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('app:import-v1 {--dry-run : Report what would be imported, writing nothing} {--force : Import without asking first}')]
#[Description("Import v1's data from the read-only legacy database. Safe to re-run.")]
class ImportV1 extends Command
{
    /** How many songbook review rows to print; the rest are counted. */
    private const int REVIEW_ROWS_SHOWN = 50;

    public function handle(LegacyImporter $importer): int
    {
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
            $this->components->warn("Songbook review: {$review->count()} new songs look like songs already in the songbook. They were kept separate.");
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
