import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useTitle } from './useTitle';

describe('useTitle', () => {
    it('names the subject and the app, and the app alone while the subject loads', () => {
        const { rerender } = renderHook(({ subject }) => useTitle(subject), { initialProps: { subject: undefined as string | undefined } });
        expect(document.title).toBe('Backstage');

        rerender({ subject: 'Friday jam' });
        expect(document.title).toBe('Friday jam · Backstage');
    });
});
