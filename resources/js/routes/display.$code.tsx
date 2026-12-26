import { createFileRoute } from '@tanstack/react-router';
import { DisplayScreen } from '@/features/display/DisplayScreen';

/** A display by the stage: no sign-in, its code is the key (agreed 2026-12-26). */
export const Route = createFileRoute('/display/$code')({
    component: DisplayPage,
});

function DisplayPage() {
    const { code } = Route.useParams();

    return <DisplayScreen code={code} />;
}
