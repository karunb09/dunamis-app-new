import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import InstructorManagementPage from "./InstructorManagementPage";
import StudentManagementPage from "./StudentManagementPage";

vi.mock("./Instructor/Instructor", () => ({ default: () => <p>instructor list</p> }));
vi.mock("./Instructor/Applications", () => ({ default: () => <p>application list</p> }));
vi.mock("./Instructor/ScheduleChangeRequests", () => ({ default: () => <p>request list</p> }));
vi.mock("./Students/EnrolledStudents", () => ({ default: () => <p>enrolled list</p> }));
vi.mock("./Students/RegisteredStudents", () => ({ default: () => <p>registered list</p> }));
vi.mock("./Students/DemoStudents", () => ({ default: () => <p>demo list</p> }));
vi.mock("./Students/ManualEnrollForm", () => ({ default: () => null }));
vi.mock("../../../components/org/ScopeBanner", () => ({ default: () => null }));

const open = (page, url) => {
  const user = { accountType: "admin", permissions: ["allAccess"] };
  const store = configureStore({ reducer: { auth: () => ({ user }) } });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>
    </Provider>
  );
};

describe("management page tabs", () => {
  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    localStorage.clear();
  });

  it.each([
    [<InstructorManagementPage />, "/i?tab=Applications", "instructorManagementActiveTab", "Instructor", "application list"],
    [<StudentManagementPage />, "/s?tab=Demo+Students", "activeTab2", "Registered Students", "demo list"],
  ])("opens the tab named in the link over the remembered one", (page, url, key, remembered, expected) => {
    localStorage.setItem(key, remembered);
    open(page, url);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it("opens the remembered tab without a link, and the default for an unknown one", () => {
    localStorage.setItem("instructorManagementActiveTab", "Schedule Change Requests");
    const { unmount } = open(<InstructorManagementPage />, "/i");
    expect(screen.getByText("request list")).toBeInTheDocument();
    unmount();
    localStorage.clear();
    open(<InstructorManagementPage />, "/i?tab=nope");
    expect(screen.getByText("instructor list")).toBeInTheDocument();
  });

  it("still switches tabs by hand after arriving from a link", () => {
    open(<StudentManagementPage />, "/s?tab=Demo+Students");
    fireEvent.click(screen.getByText("Registered Students"));
    expect(screen.getByText("registered list")).toBeInTheDocument();
    expect(localStorage.getItem("activeTab2")).toBe("Registered Students");
  });
});
