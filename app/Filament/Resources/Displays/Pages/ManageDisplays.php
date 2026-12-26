<?php

namespace App\Filament\Resources\Displays\Pages;

use App\Actions\Displays\AddDisplay;
use App\Actions\Displays\DisplayLogo;
use App\Filament\Resources\Displays\DisplayResource;
use Filament\Actions\Action;
use Filament\Actions\CreateAction;
use Filament\Forms\Components\FileUpload;
use Filament\Notifications\Notification;
use Filament\Resources\Pages\ManageRecords;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\HtmlString;
use Livewire\Features\SupportFileUploads\TemporaryUploadedFile;

class ManageDisplays extends ManageRecords
{
    protected static string $resource = DisplayResource::class;

    /** The one logo every display shows when no jam is on, at the top of the page. */
    public function getSubheading(): string|Htmlable|null
    {
        $url = app(DisplayLogo::class)->url();
        $words = 'Screens by the stage. Open a display\'s address on the laptop; it never needs to sign in.';

        if ($url === null) {
            return $words.' No logo yet: displays show "Backstage" when no jam is on.';
        }

        return new HtmlString(
            '<span style="display:flex;align-items:center;gap:12px">'
            .'<img src="'.e($url).'" alt="Logo" style="width:48px;height:48px;object-fit:contain;background:#13233a;border-radius:8px;padding:4px">'
            .'<span>'.e($words).' Displays show this logo when no jam is on.</span></span>'
        );
    }

    protected function getHeaderActions(): array
    {
        return [
            Action::make('logo')
                ->label(fn (): string => app(DisplayLogo::class)->path() === null ? 'Add a logo' : 'Change the logo')
                ->color('gray')
                ->icon('heroicon-o-photo')
                ->modalDescription('Shown large on every display when no jam is on. PNG or SVG; a transparent background looks best on the navy.')
                ->schema([
                    FileUpload::make('logo')
                        ->label('Logo')
                        ->acceptedFileTypes(['image/png', 'image/webp', 'image/jpeg', 'image/svg+xml'])
                        ->maxSize(5 * 1024)
                        ->storeFiles(false)
                        ->required(),
                ])
                ->modalSubmitActionLabel('Save')
                ->action(function (array $data): void {
                    /** @var TemporaryUploadedFile $file */
                    $file = $data['logo'];
                    app(DisplayLogo::class)->save(auth()->user(), $file->getRealPath(), $file->getClientOriginalExtension());
                    Notification::make()->title('Logo saved')->success()->send();
                }),
            Action::make('removeLogo')
                ->label('Remove the logo')
                ->color('danger')
                ->link()
                ->visible(fn (): bool => app(DisplayLogo::class)->path() !== null)
                ->requiresConfirmation()
                ->action(function (): void {
                    app(DisplayLogo::class)->remove(auth()->user());
                    Notification::make()->title('Logo removed')->success()->send();
                }),
            CreateAction::make()
                ->label('New display')
                ->using(fn (array $data): Model => app(AddDisplay::class)->handle(auth()->user(), DisplayResource::details($data))),
        ];
    }
}
