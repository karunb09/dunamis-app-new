import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import Swal from "sweetalert2";
import { updateTeacher } from "../../../redux/Intructor/teacherSlice";
import { reviewScheduleChangeRequest } from "../../../redux/scheduleChangeRequests/scheduleChangeRequestSlice";
import AdminManageMentPage from "./AdminManageMentPage";
import Applications from "./Instructor/Applications";
import Instructor from "./Instructor/Instructor";
import ScheduleChangeRequests from "./Instructor/ScheduleChangeRequests";

const thunk = vi.hoisted(() => (type) =>
  vi.fn((arg) => () => {
    const result = { type, payload: arg, meta: { requestStatus: "fulfilled" } };
    return Object.assign(Promise.resolve(result), { unwrap: () => Promise.resolve(arg) });
  })
);

vi.mock("../../../redux/Intructor/teacherSlice", () => ({
  fetchTeachers: thunk("fetch"),
  updateTeacher: thunk("update"),
  deleteTeacher: thunk("delete"),
  invalidateTeachers: () => ({ type: "invalidate" }),
}));
vi.mock("../../../redux/Intructor/teacherApplication", () => ({
  fetchAllApplications: thunk("fetch"),
  updateApplicationStatus: thunk("update"),
  deleteApplication: thunk("delete"),
  invalidateApplications: () => ({ type: "invalidate" }),
}));
vi.mock("../../../redux/scheduleChangeRequests/scheduleChangeRequestSlice", () => ({
  fetchScheduleChangeRequests: thunk("fetch"),
  reviewScheduleChangeRequest: thunk("review"),
  invalidateScheduleChangeRequests: () => ({ type: "invalidate" }),
}));
vi.mock("../../../redux/Admin/AdminSlice", () => ({ fetchAdmins: thunk("fetch"), deleteAdmin: thunk("delete") }));
vi.mock("../../../redux/User/UserSlice", () => ({ updateUser: thunk("update") }));

const person = { _id: "u1", name: { firstName: "Diya", lastName: "Shah" }, email: "diya@example.com", accountStatus: "active" };
const list = { listLoading: false, listStatus: "succeeded", error: null };
const state = {
  auth: { user: { accountType: "admin", permissions: ["allAccess"] } },
  teachers: {
    ...list,
    teachers: [{ id: "t1", user: person, studentCount: 1, salaryStatus: "due", teacherApplication: { mode: "hybrid", areaOfExpertise: "Guitar" } }],
  },
  application: {
    ...list,
    totalApplications: 1,
    allApplications: [{ _id: "a1", name: person.name, email: person.email, status: "shortlisted", mode: "online", areaOfExpertise: "Piano", yearOfExperience: 4 }],
  },
  scheduleChangeRequests: {
    ...list,
    reviewLoading: false,
    items: [
      {
        _id: "r1",
        status: "pending",
        changeType: "edit",
        teacherId: { userId: person },
        courseId: { name: "Guitar" },
        current: { days: ["monday", "thursday"], startTime: "17:00", endTime: "18:00" },
        requested: { days: ["tuesday", "friday"], startTime: "10:30", endTime: "11:30" },
        affectedStudentIds: [],
      },
    ],
  },
  admin: {
    ...list,
    admins: [{ _id: "ad1", role: "HR Manager", userId: { ...person, employeeId: "DMPL004", org: { department: "operations", designation: "hrManager" } } }],
  },
};

const Path = () => <p>{useLocation().pathname}</p>;

const open = (page, label, overrides = {}) => {
  const store = configureStore({ reducer: () => ({ ...state, ...overrides }) });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={page} />
          <Route path="*" element={<Path />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return screen.queryByRole("list", { name: label });
};

describe("instructor and admin rows on phones", () => {
  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each([
    ["Instructors", <Instructor />, ["1 student • Guitar", "Active", "hybrid", "Salary due"], "/admin/instructor-management/instructors/t1"],
    ["Applications", <Applications />, ["4 yrs • Piano", "shortlisted", "online"], "/applications/a1"],
    ["Admins", <AdminManageMentPage />, ["HR Manager", "Active", "Operations", "DMPL004"], "/admin/add-admin/ad1"],
  ])("%s: shows the key facts and opens the page from the row", (label, page, facts, path) => {
    const row = within(open(page, label)).getByRole("listitem");
    facts.forEach((fact) => expect(row).toHaveTextContent(fact));
    fireEvent.click(within(row).getByRole("link", { name: "Diya Shah" }));
    expect(screen.getByText(path)).toBeInTheDocument();
  });

  it("marks an instructor's salary as paid from the row menu", async () => {
    const fire = vi.spyOn(Swal, "fire").mockResolvedValue({ isConfirmed: true });
    const row = within(open(<Instructor />, "Instructors"));
    fireEvent.click(row.getByRole("button", { name: "Actions for Diya Shah" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mark salary as paid" }));
    expect(updateTeacher).toHaveBeenCalledWith({ id: "t1", updatedData: { salaryStatus: "paid" } });
    await waitFor(() => expect(fire).toHaveBeenCalledWith(expect.objectContaining({ title: "Salary status updated" })));
  });

  it("rejects a schedule change from the panel", async () => {
    vi.spyOn(Swal, "fire").mockResolvedValue({ isConfirmed: true, value: "Hall is booked" });
    const rows = within(open(<ScheduleChangeRequests />, "Schedule changes"));
    expect(rows.getByRole("listitem")).toHaveTextContent("Move to Tue & Fri · 10:30 AM - 11:30 AM");
    fireEvent.click(rows.getByRole("button", { name: "Diya Shah" }));
    const panel = screen.getByText("Affected learners").closest("[aria-hidden='false']");
    fireEvent.click(within(panel).getByRole("button", { name: "Reject" }));
    await waitFor(() =>
      expect(reviewScheduleChangeRequest).toHaveBeenCalledWith({ id: "r1", status: "rejected", adminNote: "Hall is booked" })
    );
  });

  it("shows why the admin list is empty when loading it fails", () => {
    expect(open(<AdminManageMentPage />, "Admins", { admin: { admins: [], listStatus: "failed", error: "Server down" } })).toBeNull();
    expect(screen.getAllByText("Server down").length).toBeGreaterThan(0);
    expect(screen.queryByText("No admins found.")).toBeNull();
  });
});
