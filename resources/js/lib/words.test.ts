import { describe, expect, it } from 'vitest';
import { listInWords } from './words';

describe('listInWords', () => {
    it.each<[string[], string]>([
        [[], ''],
        [['bass'], 'bass'],
        [['bass', 'keys'], 'bass and keys'],
        [['vocals', 'bass', 'keys'], 'vocals, bass and keys'],
    ])('joins %j as %s', (items, expected) => {
        expect(listInWords(items)).toBe(expected);
    });
});
