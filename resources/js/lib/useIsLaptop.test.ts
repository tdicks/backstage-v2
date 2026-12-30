import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIsLaptop } from './useIsLaptop';

const pretendWidth = (isWide: boolean) =>
    vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: isWide, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );

describe('useIsLaptop', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('says whether the screen is laptop-wide', () => {
        pretendWidth(true);
        expect(renderHook(() => useIsLaptop()).result.current).toBe(true);

        pretendWidth(false);
        expect(renderHook(() => useIsLaptop()).result.current).toBe(false);
    });
});
