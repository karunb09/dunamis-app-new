import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import AddCoursePage from "./AddCoursePage";

const save = vi.fn().mockResolvedValue({});
let course;
const COURSE = {
  _id: "c1",
  name: "Guitar",
  code: "GTR-1",
  description: "Chords to songs",
  mode: "online",
  courseType: "fixed",
  level: "beginner",
  certification: "certification",
  startDate: "2027-01-05T00:00:00.000Z",
  endDate: "2027-07-05T00:00:00.000Z",
  image: "guitar.png",
  isPublished: true,
  teacher: [{ _id: "t1", teacherDetail: { name: { firstName: "Ananya", lastName: "Rao" } } }],
  price: [{ sessionType: "standard", monthlyFee: 2000, fullPayment: 10800, discount: 10, installments: 6, tenurePlans: [{ months: 6, monthlyFee: 2000, discount: 10, fullPayment: 10800 }] }],
};

vi.mock("../../hooks/useCourses", () => ({
  useCourseDetailsQuery: () => ({ data: course }),
  useCreateCourse: () => ({ mutateAsync: save }),
  useUpdateCourse: () => ({ mutateAsync: save }),
}));

const store = configureStore({
  reducer: {
    content: () => ({ contentList: [], content: null, loading: false, error: null }),
    branch: () => ({ branches: [], listStatus: "succeeded" }),
    teachers: () => ({ teachers: [], loading: false, error: null, listStatus: "succeeded" }),
  },
  middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
});
store.dispatch = vi.fn();

const sent = async () => {
  await waitFor(() => expect(save).toHaveBeenCalled());
  const { courseId, updates } = save.mock.calls[0][0];
  return { courseId, ...Object.fromEntries(updates.entries()) };
};

const open = (path, data) => {
  course = data;
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/edit/:courseId" element={<AddCoursePage />} />
          <Route path="/add" element={<AddCoursePage />} />
          <Route path="*" element={<p>course list</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};
const press = (name) => fireEvent.click(screen.getByRole("button", { name }));
const goTo = (name) => fireEvent.click(screen.getByRole("tab", { name }));

describe("AddCoursePage", () => {
  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    vi.stubEnv("TZ", "America/New_York");
    save.mockClear();
    window.scrollTo = vi.fn();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("saves an untouched course with the same dates west of UTC and no instructor changes", async () => {
    open("/edit/c1", COURSE);
    press("Save changes");

    expect(await sent()).toMatchObject({
      courseId: "c1",
      startDate: "2027-01-05",
      endDate: "2027-07-05",
      teacherAdd: "[]",
      teacherRemove: "[]",
      isPublished: "true",
    });
  });

  it("reprices a plan and adds another one", async () => {
    open("/edit/c1", COURSE);
    goTo("Fees");
    fireEvent.change(screen.getByLabelText(/Monthly fee/), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("switch", { name: "Offer the 3-month plan" }));
    fireEvent.change(screen.getAllByLabelText(/Monthly fee/)[0], { target: { value: "2600" } });
    press("Save changes");

    const { price } = await sent();
    expect(JSON.parse(price)[0]).toMatchObject({
      monthlyFee: 2500,
      fullPayment: 13500,
      tenurePlans: [
        { months: 3, monthlyFee: 2600, fullPayment: 7020 },
        { months: 6, monthlyFee: 2500, fullPayment: 13500 },
      ],
    });
  });

  it("goes back to the tab with the missing field instead of saving", () => {
    open("/edit/c1", COURSE);
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: "" } });
    goTo("Media");
    press("Save changes");

    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");
  });

  it("offers Save changes on every tab when editing", () => {
    open("/edit/c1", COURSE);
    for (const tab of ["Info", "Instructors", "Fees", "Content", "Media"]) {
      goTo(tab);
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    }
  });

  it.each([
    ["a live course", true, "Save changes", "true"],
    ["a live course", true, "Unpublish", "false"],
    ["a draft", false, "Save changes", "false"],
    ["a draft", false, "Publish", "true"],
  ])("%s (live: %s): %s sends isPublished=%s", async (_name, isPublished, button, expected) => {
    open("/edit/c1", { ...COURSE, isPublished });
    press(button);
    expect((await sent()).isPublished).toBe(expected);
  });

  it("cannot be saved before the course has loaded", () => {
    open("/edit/c1", undefined);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("still steps through the tabs for a new course", () => {
    open("/add", undefined);
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    for (let step = 0; step < 4; step += 1) press("Next");
    expect(screen.getByRole("button", { name: "Submit course" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeInTheDocument();
  });
});
