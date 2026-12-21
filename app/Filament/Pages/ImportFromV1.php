<?php

namespace App\Filament\Pages;

use App\Enums\SongReviewDecision;
use App\Import\ImportReport;
use App\Import\LegacyUpload;
use App\Import\NotAV1Database;
use App\Import\SongDecisions;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\Actions;
use Filament\Schemas\Components\Component;
use Filament\Schemas\Components\EmbeddedTable;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Text;
use Filament\Schemas\Components\UnorderedList;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Table;
use Illuminate\Support\Facades\Cache;
use UnitEnum;

/**
 * Back office › Import from v1: upload v1's database, check what would come across, decide the
 * songbook near matches, import, and the file is deleted. See .ai/rules/domain/data-import.md.
 */
class ImportFromV1 extends Page implements HasTable
{
    use InteractsWithTable;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedArrowDownTray;

    protected static string|UnitEnum|null $navigationGroup = 'App';

    protected static ?string $navigationLabel = 'Import from v1';

    protected static ?string $title = 'Import from v1';

    protected static ?string $slug = 'import-from-v1';

    protected string $view = 'filament.pages.import-from-v1';

    /**
     * What the last check or import found.
     *
     * @var array{dry_run: bool, at: string, tables: array<string, array{read: int, imported: int, already: int, skipped: int}>, skipped: array<string, int>, linked: int, review: array<string, array{title: string, artist: string, near_title: string, near_artist: string, decided: string|null}>}|null
     */
    public ?array $report = null;

    /** Where the last finished import's report is kept, so it shows even if the browser gave up waiting. */
    private const string LAST_IMPORT_KEY = 'v1-import:last-report';

    /** The pending upload, looked up once per request (each lookup lists the storage disk). */
    private string|false|null $pending = false;

    public function mount(): void
    {
        $this->report = Cache::get(self::LAST_IMPORT_KEY);
    }

    public function content(Schema $schema): Schema
    {
        return $schema->components([
            Section::make('v1 database')
                ->description(fn (): string => $this->pendingSummary())
                ->schema([
                    Actions::make([$this->uploadDatabaseAction(), $this->checkAction(), $this->importAction(), $this->discardAction()]),
                ]),
            Section::make(fn (): string => $this->report === null ? '' : ($this->report['dry_run'] ? 'Check' : 'Import').' · '.$this->report['at'])
                ->visible(fn (): bool => $this->report !== null)
                ->schema(fn (): array => $this->reportComponents()),
            Section::make('Songbook review')
                ->description('These v1 songs look like songs already in the songbook. Decide each one before you import; undecided ones come across as separate songs.')
                ->visible(fn (): bool => ($this->report['review'] ?? []) !== [])
                ->schema([EmbeddedTable::make()]),
        ]);
    }

    public function uploadDatabaseAction(): Action
    {
        return Action::make('uploadDatabase')
            ->label(fn (): string => $this->pending() === null ? 'Upload and check' : 'Upload a newer copy')
            ->icon(Heroicon::OutlinedArrowUpTray)
            ->modalDescription("v1's database file, or its .sqlite.gz backup. It's checked straight away; nothing is imported until you choose Import. The file is deleted after the import, or after an hour.")
            ->schema([
                FileUpload::make('database')
                    ->label('Database')
                    ->disk(LegacyUpload::diskName())
                    ->directory(LegacyUpload::DIRECTORY)
                    ->visibility('private')
                    ->maxSize(200 * 1024)
                    ->required(),
            ])
            ->action(function (array $data): void {
                $this->upload()->keepOnly((string) $data['database']);
                $this->forgetPending();
                $this->runImport(isDryRun: true);
            });
    }

    public function checkAction(): Action
    {
        return Action::make('check')
            ->label('Check again')
            ->color('gray')
            ->visible(fn (): bool => $this->pending() !== null)
            ->action(fn () => $this->runImport(isDryRun: true));
    }

    public function importAction(): Action
    {
        return Action::make('import')
            ->label('Import')
            ->color('success')
            ->icon(Heroicon::OutlinedArrowDownTray)
            ->visible(fn (): bool => $this->pending() !== null)
            ->requiresConfirmation()
            ->modalHeading('Import v1 data?')
            ->modalDescription('Brings everything the check found into Backstage. Rows imported before are skipped, so it is safe to run again with a newer copy. The uploaded file is deleted afterwards.')
            ->modalSubmitActionLabel('Import')
            ->action(fn () => $this->runImport(isDryRun: false));
    }

    public function discardAction(): Action
    {
        return Action::make('discard')
            ->label('Delete the upload')
            ->color('danger')
            ->link()
            ->visible(fn (): bool => $this->pending() !== null)
            ->action(function (): void {
                $this->upload()->discard();
                $this->forgetPending();
                $this->report = null;
                Notification::make()->title('Upload deleted')->success()->send();
            });
    }

    public function table(Table $table): Table
    {
        return $table
            ->records(fn (): array => $this->report['review'] ?? [])
            ->paginated(false)
            ->columns([
                TextColumn::make('title')
                    ->label('v1 song')
                    ->description(fn (array $record): string => $record['artist']),
                TextColumn::make('near_title')
                    ->label('Looks like')
                    ->description(fn (array $record): string => $record['near_artist']),
                TextColumn::make('decided')
                    ->label('Decided')
                    ->placeholder('Not yet')
                    ->badge()
                    ->color('success'),
            ])
            ->recordActions([
                ActionGroup::make([
                    Action::make('same')
                        ->label('Same song')
                        ->icon(Heroicon::OutlinedLink)
                        ->action(fn (array $record) => $this->decide($record, SongReviewDecision::Merge, $record['near_title'], $record['near_artist'])),
                    Action::make('different')
                        ->label('Different song')
                        ->icon(Heroicon::OutlinedArrowsRightLeft)
                        ->action(fn (array $record) => $this->decide($record, SongReviewDecision::KeepSeparate)),
                    Action::make('fix')
                        ->label('Fix the title or artist')
                        ->icon(Heroicon::OutlinedPencil)
                        ->fillForm(fn (array $record): array => ['title' => $record['title'], 'artist' => $record['artist']])
                        ->schema([
                            TextInput::make('title')->required()->maxLength(255),
                            TextInput::make('artist')->required()->maxLength(255),
                        ])
                        ->action(fn (array $record, array $data) => $this->decide($record, SongReviewDecision::FixTitle, $data['title'], $data['artist'])),
                ]),
            ]);
    }

    private function upload(): LegacyUpload
    {
        return app(LegacyUpload::class);
    }

    private function pending(): ?string
    {
        if ($this->pending === false) {
            $this->pending = $this->upload()->pending();
        }

        return $this->pending;
    }

    private function forgetPending(): void
    {
        $this->pending = false;
    }

    private function pendingSummary(): string
    {
        $pending = $this->pending();

        if ($pending === null) {
            return 'Nothing uploaded. Upload v1\'s database to see what would come across before importing it.';
        }

        $at = $this->upload()->uploadedAt($pending);

        return "Uploaded {$at->diffForHumans()}. It's deleted after the import, or at {$at->copy()->addMinutes(LegacyUpload::KEEP_MINUTES)->format('H:i')} if it's not imported by then.";
    }

    private function runImport(bool $isDryRun): void
    {
        $pending = $this->pending();

        if ($pending === null) {
            Notification::make()->title('Nothing to import: upload v1\'s database first.')->warning()->send();

            return;
        }

        set_time_limit(300);

        try {
            $this->report = $this->summarise($this->upload()->run($pending, $isDryRun));

            if (! $isDryRun) {
                Cache::put(self::LAST_IMPORT_KEY, $this->report, now()->addDays(30));
            }

            $this->flushCachedTableRecords();
        } catch (NotAV1Database $exception) {
            $this->upload()->discard();
            $this->forgetPending();
            $this->report = null;
            Notification::make()->title("Couldn't use that file")->body($exception->getMessage())->danger()->persistent()->send();

            return;
        } finally {
            if (! $isDryRun) {
                $this->upload()->discard();
                $this->forgetPending();
            }
        }

        Notification::make()
            ->title($isDryRun ? 'Checked: nothing was written' : 'Imported, and the upload is deleted')
            ->success()
            ->send();
    }

    /** @return array{dry_run: bool, at: string, tables: array<string, array{read: int, imported: int, already: int, skipped: int}>, skipped: array<string, int>, linked: int, review: array<string, array{title: string, artist: string, near_title: string, near_artist: string, decided: string|null}>} */
    private function summarise(ImportReport $report): array
    {
        return [
            'dry_run' => $report->isDryRun,
            'at' => now()->format('j M, H:i'),
            'tables' => $report->tables(),
            'skipped' => collect($report->skipped())->countBy(fn (array $skip): string => "{$skip['table']}: {$skip['reason']}")->sortDesc()->all(),
            'linked' => $report->linkedToMemberCount(),
            'review' => collect($report->review())
                ->mapWithKeys(fn (array $row): array => [md5(mb_strtolower("{$row['title']}|{$row['artist']}")) => [
                    'title' => $row['title'],
                    'artist' => $row['artist'],
                    'near_title' => $row['near_title'],
                    'near_artist' => $row['near_artist'],
                    'decided' => null,
                ]])
                ->all(),
        ];
    }

    /** @return list<Component> */
    private function reportComponents(): array
    {
        if ($this->report === null) {
            return [];
        }

        $isDryRun = $this->report['dry_run'];
        $lines = collect($this->report['tables'])->map(fn (array $counts, string $table): Text => Text::make(sprintf(
            '%s: %d read · %d %s · %d already here · %d skipped',
            $table,
            $counts['read'],
            $counts['imported'],
            $isDryRun ? 'would come across' : 'imported',
            $counts['already'],
            $counts['skipped'],
        )))->values()->all();

        $components = [
            Text::make($isDryRun ? 'Nothing was written. Import brings this across:' : 'Brought across:'),
            UnorderedList::make($lines),
        ];

        if ($this->report['linked'] > 0) {
            $components[] = Text::make("{$this->report['linked']} hand-written names given to the member with that name.");
        }

        if ($this->report['skipped'] !== []) {
            $components[] = Text::make('Skipped, and why:');
            $components[] = UnorderedList::make(collect($this->report['skipped'])
                ->map(fn (int $count, string $reason): Text => Text::make("{$reason} ({$count})"))
                ->values()
                ->all());
        }

        return $components;
    }

    /** @param  array{title: string, artist: string, near_title: string, near_artist: string, decided: string|null}  $record */
    private function decide(array $record, SongReviewDecision $decision, ?string $title = null, ?string $artist = null): void
    {
        app(SongDecisions::class)->decide($record['title'], $record['artist'], $decision, $title, $artist);

        $key = md5(mb_strtolower("{$record['title']}|{$record['artist']}"));

        if (isset($this->report['review'][$key])) {
            $this->report['review'][$key]['decided'] = match ($decision) {
                SongReviewDecision::Merge => "Same song as {$title}",
                SongReviewDecision::KeepSeparate => 'Different song',
                SongReviewDecision::FixTitle => "Fixed: {$title} – {$artist}",
            };
            $this->flushCachedTableRecords();
        }

        Notification::make()->title("Saved: {$record['title']}. It applies when you import.")->success()->send();
    }
}
