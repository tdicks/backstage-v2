{{-- Filament leaves a page with a table to render action modals through the table, but this
     page only shows its table after a check, so the modals are rendered here too (once). --}}
<x-filament-panels::page>
    {{ $this->content }}

    <x-filament-actions::modals />
</x-filament-panels::page>
