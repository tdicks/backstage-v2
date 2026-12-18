import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InlinePicker } from "./InlinePicker";

const options = [
    { id: "bvox", label: "Backing vocals" },
    { id: "gtr", label: "Guitar" },
    { id: "bass", label: "Bass" },
];

function renderPicker(onConfirm = vi.fn(), onClose = vi.fn()) {
    render(
        <InlinePicker
            prompt="Take your name off"
            options={options}
            confirmLabel={(picked) =>
                `Take off ${picked.map((option) => option.label.toLowerCase()).join(" and ")}`
            }
            emptyLabel="Pick a part"
            onConfirm={onConfirm}
            onClose={onClose}
        />,
    );
}

describe("InlinePicker", () => {
    it("lets you tick several options, then confirm them together", async () => {
        const onConfirm = vi.fn();
        renderPicker(onConfirm);

        expect(
            screen.getByRole("button", { name: "Backing vocals" }),
        ).toHaveFocus();
        expect(
            screen.getByRole("button", { name: "Pick a part" }),
        ).toBeDisabled();

        await userEvent.click(screen.getByRole("button", { name: "Guitar" }));
        await userEvent.click(screen.getByRole("button", { name: "Bass" }));

        expect(screen.getByRole("button", { name: "Guitar" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        await userEvent.click(
            screen.getByRole("button", { name: "Take off guitar and bass" }),
        );

        expect(onConfirm).toHaveBeenCalledWith(["gtr", "bass"]);
    });

    it("unticks an option tapped twice", async () => {
        renderPicker();

        await userEvent.click(screen.getByRole("button", { name: "Guitar" }));
        await userEvent.click(screen.getByRole("button", { name: "Guitar" }));

        expect(screen.getByRole("button", { name: "Guitar" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(
            screen.getByRole("button", { name: "Pick a part" }),
        ).toBeDisabled();
    });

    it("closes with Escape or Cancel without confirming", async () => {
        const onConfirm = vi.fn();
        const onClose = vi.fn();
        renderPicker(onConfirm, onClose);

        await userEvent.keyboard("{Escape}");
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(onClose).toHaveBeenCalledTimes(2);
        expect(onConfirm).not.toHaveBeenCalled();
    });
});
