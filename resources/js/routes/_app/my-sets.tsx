import { createFileRoute } from '@tanstack/react-router';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';

export const Route = createFileRoute('/_app/my-sets')({
    component: () => <PlacePlaceholder title="My sets" intro="Sets you run or are planning will show here." />,
});
