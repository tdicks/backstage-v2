import { createFileRoute } from '@tanstack/react-router';
import { MySetsView } from '@/features/mysets/MySetsView';

export const Route = createFileRoute('/_app/my-sets')({
    component: () => (
        <div className="mx-auto w-full max-w-[45rem]">
            <MySetsView />
        </div>
    ),
});
