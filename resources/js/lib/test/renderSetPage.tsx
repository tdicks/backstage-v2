import { QueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { UndoProvider } from '@/components/UndoToast';
import { plannedSetOptions } from '@/features/sets/queries';
import { SetPageView } from '@/features/sets/SetPageView';
import { sheetKeys, type JamSheet } from '@/features/sheet/queries';
import { renderWithProviders } from './render';

/**
 * Renders a set's own page from a jam's sheet already in the cache, as if opened from "Open set ›",
 * so tests of the set's own controls needn't answer the page's first look-ups.
 */
export async function renderSetPage(sheet: JamSheet, setId = sheet.sets[0]?.id ?? 0): Promise<QueryClient> {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
    const sets = sheet.sets.map((set) => ({ ...set, jam_id: sheet.id }));
    const set = sets.find((candidate) => candidate.id === setId);
    queryClient.setQueryData(sheetKeys.jam(sheet.id), { ...sheet, sets });
    queryClient.setQueryData(plannedSetOptions(setId).queryKey, { ...sheet, id: -setId, sets: set ? [set] : [] });

    // The Undo toasts sit outside the pages, as in the app, so one offered before leaving a page stays.
    await renderWithProviders(
        <>
            <SetPageView setId={setId} />
            <Where />
        </>,
        { path: `/sets/${setId}`, queryClient, around: (children) => <UndoProvider>{children}</UndoProvider> },
    );

    return queryClient;
}

/** Where the page is now ("At /jams/3"), to see where a change took it. */
function Where() {
    return <p>At {useRouterState({ select: (state) => state.location.pathname })}</p>;
}
