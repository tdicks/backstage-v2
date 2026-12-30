import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { meQueryOptions } from '@/features/auth/queries';
import { YouLinks, youColumns } from '@/features/you/YouLinks';
import { YourDetailsView } from '@/features/you/YourDetailsView';

export const Route = createFileRoute('/_app/you')({
    component: YouPage,
});

/** You: your pages as a list. On a laptop Your details shows beside the list, so the right is never empty (agreed 2026-12-30). */
function YouPage() {
    useTitle('You');
    const { data: me } = useQuery(meQueryOptions());

    return (
        <div className={youColumns}>
            <YouLinks current="details" isMarkOnlyWide />
            <div className="hidden flex-col gap-3 lg:flex">
                <h2 className="pt-12 text-section text-desk-ink">Your details</h2>
                {me ? <YourDetailsView me={me} /> : null}
            </div>
        </div>
    );
}
