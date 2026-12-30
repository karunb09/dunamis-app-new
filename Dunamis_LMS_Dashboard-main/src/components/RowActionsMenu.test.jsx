import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import RowActionsMenu from "./RowActionsMenu";

const setup = () => {
  const handlers = { openCard: vi.fn(), edit: vi.fn(), remove: vi.fn() };
  render(
    <div onClick={handlers.openCard}>
      <RowActionsMenu
        title="Guitar"
        items={[
          { label: "Edit", onClick: handlers.edit },
          { label: "Delete", danger: true, onClick: handlers.remove },
        ]}
      />
    </div>
  );
  fireEvent.click(screen.getByRole("button", { name: "Actions for Guitar" }));
  return handlers;
};

describe("RowActionsMenu", () => {
  it("runs the chosen action without opening the card it sits on", () => {
    const { openCard, edit, remove } = setup();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(edit).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(openCard).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on Escape and gives focus back to the button", () => {
    setup();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for Guitar" })).toHaveFocus();
  });
});
