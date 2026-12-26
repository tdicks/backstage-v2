import { describe, expect, it } from 'vitest';
import { splitTitle, titleSize } from './DisplayScreen';

describe('song titles on the display', () => {
    it('mutes a trailing version note so the name reads first', () => {
        expect(splitTitle('High School Never Ends (Main Version - Explicit)')).toEqual({ name: 'High School Never Ends', extra: '(Main Version - Explicit)' });
        expect(splitTitle('Paranoid [Live]')).toEqual({ name: 'Paranoid', extra: '[Live]' });
        expect(splitTitle('(Sittin’ On) The Dock of the Bay')).toEqual({ name: '(Sittin’ On) The Dock of the Bay', extra: null });
    });

    it('gets smaller as the name gets longer, so it stays on one line', () => {
        expect(titleSize('Paranoid')).toBe(60);
        expect(titleSize('Bohemian Rhapsody Is Long Enough')).toBe(50);
        expect(titleSize('A Name That Goes On And On And On For Ages')).toBe(42);
        expect(titleSize('An Even Longer Name That Really Will Not Fit On Any Screen')).toBe(36);
    });
});
