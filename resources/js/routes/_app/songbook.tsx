import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';

export const Route = createFileRoute('/_app/songbook')({
    component: () => <PlacePlaceholder title="Songbook" intro="Every song in the shared songbook will show here." />,
});
