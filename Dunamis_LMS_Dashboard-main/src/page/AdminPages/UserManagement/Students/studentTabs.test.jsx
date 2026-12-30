import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as studentApi from "../../../../api/studentApi";
import EnrolledStudents from "./EnrolledStudents";
import RegisteredStudents from "./RegisteredStudents";

vi.mock("../../../../api/studentApi");

const student = (_id, firstName, fields = {}) => ({
  _id,
  mode: "online",
  userId: { _id: `u${_id}`, name: { firstName, lastName: "Rao" }, email: `${firstName.toLowerCase()}@example.com`, mobileNo: 9000000001, createdAt: "2020-11-19T10:00:00Z" },
  followUps: { followUp1: "completed", followUp2: "pending", followUp3: "pending", response: "" },
  enrolledCourses: [
    { courseId: { _id: "c1", name: "Guitar Basics" }, progress: 40 },
    { courseId: { _id: "c2", name: "Kathak" }, progress: 60 },
  ],
  payments: [],
  ...fields,
});
const many = Array.from({ length: 14 }, (_, i) => student(String(i), `Learner${String.fromCharCode(65 + i)}`));

const Profile = () => {
  const { pathname, state } = useLocation();
  return <p>{`${pathname} ${state.student.userId.name.firstName}`}</p>;
};

const open = async (tab, label) => {
  const auth = () => ({ token: "t", user: { accountType: "admin", permissions: ["allAccess"] } });
  render(
    <Provider store={configureStore({ reducer: { auth } })}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={tab} />
            <Route path="*" element={<Profile />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
  await screen.findByRole("list", { name: label });
  return within(screen.getByRole("list", { name: label }));
};

describe("student tabs on phones", () => {
  beforeEach(() => {
    localStorage.clear();
    studentApi.fetchStudentsByType.mockResolvedValue({ enrolled: many, registered: many, demo: [] });
    studentApi.updateStudent.mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("opens an enrolled student's profile from the row", async () => {
    const list = await open(<EnrolledStudents />, "Enrolled students");
    expect(list.getAllByRole("listitem")).toHaveLength(12);
    const row = list.getByRole("link", { name: "LearnerA Rao" });
    expect(row.closest("li")).toHaveTextContent("Guitar Basics +1 more");
    expect(row.closest("li")).toHaveTextContent("50% done");
    fireEvent.click(row);
    expect(screen.getByText("/admin/student-management/students/0 LearnerA")).toBeInTheDocument();
  });

  it("goes back to the first page when the search changes", async () => {
    await open(<RegisteredStudents />, "Registered students");
    const list = () => within(screen.getByRole("list", { name: "Registered students" }));
    fireEvent.click(screen.getAllByRole("button", { name: "2" })[0]);
    expect(list().getAllByRole("listitem")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Search students"), { target: { value: "learner" } });
    expect(list().getAllByRole("listitem")).toHaveLength(12);
  });

  it("saves only the changed follow-ups, and keeps a completed one locked", async () => {
    const list = await open(<RegisteredStudents />, "Registered students");
    expect(list.getByRole("button", { name: "LearnerA Rao" }).closest("li")).toHaveTextContent("Follow-ups 1/3");
    fireEvent.click(list.getByRole("button", { name: "LearnerA Rao" }));

    expect(screen.queryByRole("group", { name: "1st follow-up" })).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "2nd follow-up" })).getByRole("button", { name: "Contacted" }));
    fireEvent.change(screen.getByLabelText("Response"), { target: { value: "Call after 6 PM " } });
    expect(studentApi.updateStudent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(studentApi.updateStudent).toHaveBeenCalledTimes(1));
    expect(studentApi.updateStudent).toHaveBeenCalledWith("0", { followUps: { followUp2: "contacted", response: "Call after 6 PM" } });
  });

  it("keeps the edits when saving fails", async () => {
    studentApi.updateStudent.mockRejectedValue(new Error("Server down"));
    const list = await open(<RegisteredStudents />, "Registered students");
    fireEvent.click(list.getByRole("button", { name: "LearnerA Rao" }));
    fireEvent.change(screen.getByLabelText("Response"), { target: { value: "Busy" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    expect(studentApi.updateStudent).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Response")).toHaveValue("Busy");
  });
});
