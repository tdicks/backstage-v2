import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';

export const Route = createFileRoute('/_app/')({
    component: () => <PlacePlaceholder title="Home" intro="Your next jam, what needs you, and gaps you could fill will show here." />,
});
