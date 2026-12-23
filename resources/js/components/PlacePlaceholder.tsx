type PlacePlaceholderProps = {
    title: string;
    intro: string;
};

/** Temporary page body for places not built yet. */
export function PlacePlaceholder({ title, intro }: PlacePlaceholderProps) {
    return (
        <section className="flex flex-col gap-2">
            <h1 className="text-title">{title}</h1>
            <p className="text-desk-muted">{intro}</p>
        </section>
    );
}
