import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Room kept under the last row for "+ N more sets". */
const MORE_HEIGHT = 34;

/**
 * A list that shows only the rows that fit whole in the space it's given, however tall the band
 * above has grown (a long title, a six-part crew, the last orders strip). Rows that don't fit stay
 * laid out but hidden, so they can be measured; `more` says how many were left off.
 */
export function Fit({
    rows,
    more,
    label,
    bleed = 0,
}: {
    rows: { key: string; node: ReactNode }[];
    more?: (hidden: number) => ReactNode;
    label?: string;
    /** Room either side for a row that's picked out to reach past the text, without being clipped. */
    bleed?: number;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [fits, setFits] = useState(rows.length);

    useLayoutEffect(() => {
        const element = box.current;

        if (element === null) {
            return;
        }

        const measure = () => {
            const limit = element.clientHeight;
            const children = Array.from(element.querySelectorAll<HTMLElement>(':scope > [data-fit-row]'));

            if (limit === 0) {
                setFits(children.length);

                return;
            }

            let count = 0;

            for (const [index, child] of children.entries()) {
                const isLast = index === children.length - 1;
                const roomBelow = more && !isLast ? MORE_HEIGHT : 0;

                if (child.offsetTop + child.offsetHeight + roomBelow > limit) {
                    break;
                }

                count = index + 1;
            }

            setFits(count);
        };

        measure();

        if (typeof ResizeObserver === 'undefined') {
            return;
        }

        const observer = new ResizeObserver(measure);
        observer.observe(element);

        return () => observer.disconnect();
    });

    const hidden = rows.length - fits;
    const lastShown = fits > 0 ? box.current?.querySelectorAll<HTMLElement>(':scope > [data-fit-row]')[fits - 1] : undefined;

    return (
        <div
            ref={box}
            role={label ? 'list' : undefined}
            aria-label={label}
            style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', margin: `0 -${bleed}px`, padding: `0 ${bleed}px` }}
        >
            {rows.map((row, index) => (
                <div
                    key={row.key}
                    data-fit-row=""
                    role={label ? 'listitem' : undefined}
                    aria-hidden={index >= fits ? true : undefined}
                    style={index >= fits ? { visibility: 'hidden' } : undefined}
                >
                    {row.node}
                </div>
            ))}
            {more && hidden > 0 ? (
                <div style={{ position: 'absolute', left: bleed, right: bleed, top: lastShown ? lastShown.offsetTop + lastShown.offsetHeight : 0 }}>
                    {more(hidden)}
                </div>
            ) : null}
        </div>
    );
}
