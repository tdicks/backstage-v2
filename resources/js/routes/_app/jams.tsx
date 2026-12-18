import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';

export const Route = createFileRoute('/_app/jams')({
    component: JamsPage,
});

function JamsPage() {
    return (
        <div className="flex flex-col gap-6">
            <PlacePlaceholder title="Jams" intro="Upcoming jams will show here. Open one to see when and where it is, and its sign-up sheet." />
            <ExampleSheet />
        </div>
    );
}
