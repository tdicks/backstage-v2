import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitWithin, shrinkPhoto } from './shrinkPhoto';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('shrinkPhoto', () => {
    it('fits a phone photo inside 1024px on its longest side, keeping its shape', () => {
        expect(fitWithin(4032, 3024)).toEqual({ width: 1024, height: 768 });
        expect(fitWithin(3024, 4032)).toEqual({ width: 768, height: 1024 });
    });

    it('never makes a small picture bigger', () => {
        expect(fitWithin(600, 400)).toEqual({ width: 600, height: 400 });
    });

    it('sends the photo as it is when the browser cannot shrink it', async () => {
        const file = new File(['photo'], 'me.heic', { type: 'image/heic' });
        vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('Unsupported')));

        expect(await shrinkPhoto(file)).toBe(file);
    });
});
