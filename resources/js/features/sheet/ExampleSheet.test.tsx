import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { UndoProvider } from "@/components/UndoToast";
import { createTestQueryClient } from "@/lib/test/render";
import { ExampleSheet } from "./ExampleSheet";

function renderSheet() {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <UndoProvider>
                <ExampleSheet saveDelayMs={0} />
            </UndoProvider>
        </QueryClientProvider>,
    );
}

describe("ExampleSheet", () => {
    it("signs you up when you tap a free slot, joining your other parts on that song", async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole("button", {
                name: "Sign up for guitar on Valerie",
            }),
        );

        expect(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals, guitar and bass",
            }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: "Sign up for guitar on Valerie",
            }),
        ).not.toBeInTheDocument();
    });

    it("shows one note for all of a person's parts on a song", () => {
        renderSheet();

        expect(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals and bass",
            }),
        ).toHaveAttribute("aria-expanded", "false");
        expect(
            screen.getByRole("group", { name: "Vocals and Keys, Jo" }),
        ).toBeInTheDocument();
    });

    it("takes your name off the parts you tick in the line under the note, with undo", async () => {
        renderSheet();

        const note = screen.getByRole("button", {
            name: "Your parts on Valerie: backing vocals and bass",
        });
        await userEvent.click(note);
        expect(note).toHaveAttribute("aria-expanded", "true");

        await userEvent.click(screen.getByRole("button", { name: "Bass" }));
        await userEvent.click(
            screen.getByRole("button", { name: "Take off bass" }),
        );

        expect(
            screen.getByRole("button", {
                name: "Take your name off backing vocals on Valerie",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Sign up for bass on Valerie" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Took your name off bass on Valerie"),
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals and bass",
            }),
        ).toBeInTheDocument();
    });

    it("takes your name off several parts at once", async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole("button", {
                name: "Sign up for guitar on Valerie",
            }),
        );
        await userEvent.click(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals, guitar and bass",
            }),
        );
        await userEvent.click(
            screen.getByRole("button", { name: "Backing vocals" }),
        );
        await userEvent.click(screen.getByRole("button", { name: "Guitar" }));
        await userEvent.click(
            screen.getByRole("button", {
                name: "Take off backing vocals and guitar",
            }),
        );

        expect(
            screen.getByRole("button", {
                name: "Take your name off bass on Valerie",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                "Took your name off backing vocals and guitar on Valerie",
            ),
        ).toBeInTheDocument();
    });

    it("takes your name off all your parts on a song", async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals and bass",
            }),
        );
        await userEvent.click(
            screen.getByRole("button", { name: "Backing vocals" }),
        );
        await userEvent.click(screen.getByRole("button", { name: "Bass" }));
        await userEvent.click(
            screen.getByRole("button", { name: "Take off all your parts" }),
        );

        expect(
            screen.getByRole("button", {
                name: "Sign up for backing vocals on Valerie",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Sign up for bass on Valerie" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Took your name off Valerie"),
        ).toBeInTheDocument();
    });

    it("changes nothing when you cancel", async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals and bass",
            }),
        );
        await userEvent.click(screen.getByRole("button", { name: "Bass" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(
            screen.getByRole("button", {
                name: "Your parts on Valerie: backing vocals and bass",
            }),
        ).toHaveAttribute("aria-expanded", "false");
        expect(
            screen.queryByRole("group", { name: "Take your name off" }),
        ).not.toBeInTheDocument();
    });

    it("takes your name off straight away when you only have one part on the song", async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole("button", {
                name: "Take your name off guitar on Enter Sandman",
            }),
        );

        expect(
            screen.getByRole("button", {
                name: "Sign up for guitar on Enter Sandman",
            }),
        ).toBeInTheDocument();
    });

    it("lets you answer when the owner has asked you", async () => {
        renderSheet();

        expect(
            screen.getByRole("group", { name: "Vocals, Asked Jo" }),
        ).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "I'm in" }));

        expect(
            screen.getByRole("button", {
                name: "Take your name off bass on Superstition",
            }),
        ).toBeInTheDocument();
    });

    it("does not let you sign up to a set that is not taking names", () => {
        renderSheet();

        expect(
            screen.queryByRole("button", { name: /Mr Brightside/ }),
        ).not.toBeInTheDocument();
        expect(screen.getAllByText("Not taking names").length).toBeGreaterThan(
            0,
        );
    });
});
