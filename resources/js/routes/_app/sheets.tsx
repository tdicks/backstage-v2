import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';

export const Route = createFileRoute('/_app/sheets')({
    component: SheetsPage,
});

function SheetsPage() {
    return (
        <div className="flex flex-col gap-6">
            <PlacePlaceholder title="Sheets" intro="The sign-up sheets for upcoming jams will show here." />
            <ExampleSheet />
        </div>
    );
}
