import { createFileRoute } from '@tanstack/react-router';
import { SongbookView } from '@/features/songbook/SongbookView';

export const Route = createFileRoute('/_app/songbook/')({
    component: () => (
        <div className="mx-auto w-full max-w-[45rem]">
            <SongbookView />
        </div>
    ),
});
