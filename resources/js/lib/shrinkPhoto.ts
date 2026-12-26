/** The longest side a photo is sent at. The server cuts its 512px square from this. */
export const SENT_SIZE = 1024;

/** Fits a picture inside `max` on its longest side, never making it bigger. */
export function fitWithin(width: number, height: number, max: number = SENT_SIZE): { width: number; height: number } {
    const scale = Math.min(1, max / Math.max(width, height));

    return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Shrinks a photo on the phone before it's sent (agreed 2026-12-26): about 1024px as a JPEG, a few
 * hundred KB instead of several MB, so it's quick on mobile data and well inside any upload limit.
 * Turned the right way up on the way. If the browser can't, the photo goes as it is.
 */
export async function shrinkPhoto(file: File): Promise<File> {
    if (typeof createImageBitmap !== 'function') {
        return file;
    }

    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const size = fitWithin(bitmap.width, bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext('2d');

        if (!context) {
            return file;
        }

        context.drawImage(bitmap, 0, 0, size.width, size.height);
        bitmap.close();
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));

        return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
    } catch {
        return file;
    }
}
