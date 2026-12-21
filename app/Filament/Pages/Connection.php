<?php

namespace App\Filament\Pages;

use App\Support\Sheet\LiveHealth;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Pages\Page;
use Filament\Schemas\Components\Actions;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Text;
use Filament\Schemas\Components\UnorderedList;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use UnitEnum;

/**
 * Back office › Connection: whether live updates work, so a sheet changes on everyone's phone at
 * once. Without them, phones check every 10–30 seconds instead. See LiveHealth.
 */
class Connection extends Page
{
    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedSignal;

    protected static string|UnitEnum|null $navigationGroup = 'App';

    protected static ?string $navigationLabel = 'Connection';

    protected static ?string $title = 'Connection';

    protected static ?string $slug = 'connection';

    /**
     * The last check (see LiveHealth::check()).
     *
     * @var array{driver: string, is_set_up: bool, browser: array{key: string, host: string, port: int, scheme: string}|null, server: array{is_reached: bool, ms: int|null, error: string|null}, jams: list<array{jam: string, people: list<string>}>}
     */
    public array $health;

    public string $checkedAt = '';

    public function mount(): void
    {
        $this->check();
    }

    public function check(): void
    {
        $this->health = LiveHealth::check();
        $this->checkedAt = now()->format('H:i:s');
    }

    public function content(Schema $schema): Schema
    {
        return $schema->components([
            Section::make(fn (): string => $this->summary())
                ->description(fn (): string => 'Checked at '.$this->checkedAt)
                ->schema([
                    UnorderedList::make(fn (): array => array_map(fn (string $line): Text => Text::make($line), $this->setUpLines())),
                    Actions::make([
                        Action::make('checkAgain')
                            ->label('Check again')
                            ->color('gray')
                            ->icon(Heroicon::OutlinedArrowPath)
                            ->action(fn () => $this->check()),
                    ]),
                ]),
            Section::make('Connected now')
                ->description('People with a jam’s sheet open and a connection. Anyone missing gets changes by checking every 10–30 seconds.')
                ->visible(fn (): bool => $this->health['server']['is_reached'])
                ->schema(fn (): array => $this->health['jams'] === []
                    ? [Text::make('Nobody has a sheet open right now.')]
                    : [UnorderedList::make(array_map(
                        fn (array $jam): Text => Text::make($jam['jam'].': '.implode(', ', $jam['people'])),
                        $this->health['jams'],
                    ))]),
        ]);
    }

    /** One line for the whole picture. */
    private function summary(): string
    {
        return match (true) {
            ! $this->health['is_set_up'] => 'Live updates are off',
            ! $this->health['server']['is_reached'] => 'Can’t reach the Reverb server',
            $this->health['browser'] === null => 'Phones aren’t told where to connect',
            default => 'Live updates are working',
        };
    }

    /** @return list<string> */
    private function setUpLines(): array
    {
        $health = $this->health;
        $browser = $health['browser'];
        $server = $health['server'];

        return array_values(array_filter([
            'Broadcasting: '.$health['driver'].($health['driver'] === 'reverb' ? '' : ' (needs to be reverb, with REVERB_APP_ID, REVERB_APP_KEY, REVERB_APP_SECRET and REVERB_HOST set)'),
            $health['is_set_up'] ? ($server['is_reached'] ? 'Reverb server: reached in '.$server['ms'].' ms' : 'Reverb server: '.($server['error'] ?? 'not reached')) : null,
            $browser === null
                ? 'Phones connect to: nowhere, so they check every 10–30 seconds'
                : 'Phones connect to: '.$browser['scheme'].'://'.$browser['host'].':'.$browser['port'],
        ]));
    }
}
