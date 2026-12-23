import { describe, expect, it } from 'vitest';
import { cn, textStyles } from './cn';

describe('cn and the text styles', () => {
    it('keeps a text style beside a colour', () => {
        for (const style of textStyles) {
            expect(cn(`text-${style}`, 'text-muted')).toBe(`text-${style} text-muted`);
        }
    });

    it('lets a later text style or size win over an earlier one', () => {
        expect(cn('text-body', 'text-detail')).toBe('text-detail');
        expect(cn('text-sm', 'text-detail')).toBe('text-detail');
        expect(cn('text-detail', 'text-sm')).toBe('text-sm');
    });
});
