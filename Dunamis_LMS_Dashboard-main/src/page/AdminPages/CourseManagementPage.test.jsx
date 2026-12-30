import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CourseManagementPage from "./CourseManagementPage";

const update = vi.fn().mockResolvedValue({});
const course = (fields) => ({ level: "beginner", mode: "online", category: { name: "Music" }, teacher: [], ...fields });
const COURSES = [
  course({ _id: "1", name: "Guitar", isPublished: true, totalStudents: 4, price: [{ isSelected: true, monthlyFee: 2910 }] }),
  course({ _id: "2", name: "Painting", isPublished: true, mode: "offline", branchCount: 3, price: [] }),
  course({ _id: "3", name: "Flute", isPublished: false, price: [] }),
];

vi.mock("../../hooks/useCourses", () => ({
  useCoursesQuery: () => ({ data: COURSES, isLoading: false, isError: false }),
  useUpdateCourse: () => ({ mutateAsync: update }),
  useDeleteCourse: () => ({ mutateAsync: vi.fn() }),
}));

const phoneList = () => within(screen.getByRole("list", { name: "Courses" }));

describe("CourseManagementPage on a phone", () => {
  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    localStorage.clear();
    update.mockClear();
    render(
      <MemoryRouter>
        <CourseManagementPage />
      </MemoryRouter>
    );
  });

  it("lists the active courses with their fee, each linking to its page", () => {
    const list = phoneList();
    expect(list.getAllByRole("link").map((link) => link.textContent)).toEqual(["Guitar", "Painting"]);
    expect(list.getByRole("link", { name: "Guitar" })).toHaveAttribute("href", "/course/1");
    expect(list.getByText("₹2,910/mo")).toBeInTheDocument();
    expect(list.getByText("No fee set")).toBeInTheDocument();
  });

  it("switches to drafts and publishes one from the row menu", async () => {
    fireEvent.click(screen.getByRole("tab", { name: "Drafts (1)" }));
    const list = phoneList();
    expect(list.getAllByRole("link").map((link) => link.textContent)).toEqual(["Flute"]);

    fireEvent.click(list.getByRole("button", { name: "Actions for Flute" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Publish" }));
    expect(update).toHaveBeenCalledWith({ courseId: "3", updates: { isPublished: true } });
  });

  it("filters with chips, counts the matches, and removes a filter from its tag", () => {
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const sheet = within(screen.getByRole("dialog", { name: "Filter courses" }));
    fireEvent.click(within(sheet.getByRole("group", { name: "Mode" })).getByRole("button", { name: "offline" }));
    fireEvent.click(sheet.getByRole("button", { name: "Show 1 course" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(phoneList().getAllByRole("link").map((link) => link.textContent)).toEqual(["Painting"]);

    fireEvent.click(screen.getByRole("button", { name: "Remove Offline" }));
    expect(phoneList().getAllByRole("link")).toHaveLength(2);
  });

  it("sorts from the menu and marks the current choice", () => {
    fireEvent.click(screen.getByRole("button", { name: "Sort: Name A-Z" }));
    expect(screen.getByRole("menuitemradio", { name: "Name A-Z" })).toBeChecked();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Price High to Low" }));

    expect(screen.queryByRole("menu")).toBeNull();
    expect(phoneList().getAllByRole("link").map((link) => link.textContent)).toEqual(["Guitar", "Painting"]);
    fireEvent.click(screen.getByRole("button", { name: "Sort: Price High to Low" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Name Z-A" }));
    expect(phoneList().getAllByRole("link").map((link) => link.textContent)).toEqual(["Painting", "Guitar"]);
  });
});
