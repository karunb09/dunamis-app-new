import React, { useState } from "react";
import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ListToolbar from "./ListToolbar";

const FIELDS = [
  { key: "fee", label: "Fee status", options: [{ value: "due", label: "Fee due" }, { value: "paid", label: "Fee paid" }] },
  { keys: ["from", "to"], label: "Joined", type: "dates" },
];
const EMPTY = { fee: "", from: "", to: "" };

const Page = () => {
  const [filters, setFilters] = useState(EMPTY);
  const [search, setSearch] = useState("");
  return (
    <>
      <ListToolbar
        nouns={["student", "students"]}
        count={1}
        search={search}
        onSearchChange={setSearch}
        sortOptions={[{ value: "", label: "Default order" }]}
        sort=""
        onSortChange={() => {}}
        fields={FIELDS}
        filters={filters}
        onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
      />
      <output>{JSON.stringify({ ...filters, search })}</output>
    </>
  );
};

const state = () => JSON.parse(screen.getByRole("status").textContent);

describe("ListToolbar", () => {
  it("shows one tag per filter, removes them singly and clears the rest with the search", () => {
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const sheet = within(screen.getByRole("dialog", { name: "Filter students" }));
    fireEvent.click(sheet.getByRole("button", { name: "Fee due" }));
    fireEvent.change(sheet.getByLabelText("From"), { target: { value: "2026-12-01" } });
    fireEvent.change(sheet.getByLabelText("To"), { target: { value: "2026-12-24" } });
    fireEvent.click(sheet.getByRole("button", { name: "Show 1 student" }));
    expect(state()).toEqual({ fee: "due", from: "2026-12-01", to: "2026-12-24", search: "" });

    fireEvent.click(screen.getByRole("button", { name: "Remove Joined 1 Dec 2026 – 24 Dec 2026" }));
    expect(state()).toMatchObject({ fee: "due", from: "", to: "" });

    fireEvent.change(screen.getByLabelText("Search students"), { target: { value: "asha" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(state()).toEqual({ ...EMPTY, search: "" });
  });
});
