import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';

export const Route = createFileRoute('/_app/sheets')({
    component: () => <PlacePlaceholder title="Sheets" intro="The sign-up sheets for upcoming jams will show here." />,
});
