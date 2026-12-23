import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');

/** Every component and page file, not tests or generated types. */
function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            return sourceFiles(path);
        }
        return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts') && !name.endsWith('.gen.ts') ? [path] : [];
    });
}

/** Tailwind's own sizes, which are switched off in app.css, and one-off sizes like text-[13px]. */
const oldSize = /(?<![\w-])(?:[a-z]+:)?text-(?:xs|sm|base|lg|xl|[2-9]xl|\[\d[\d.]*(?:px|rem|em)\])(?![\w-])/g;

describe('text styles', () => {
    it('sizes text only with the six named styles', () => {
        const found = sourceFiles(root).flatMap((file) =>
            [...readFileSync(file, 'utf8').matchAll(oldSize)].map((match) => `${relative(root, file)}: ${match[0]}`),
        );

        expect(found).toEqual([]);
    });
});
