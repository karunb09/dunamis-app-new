import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios from "../../../../api/axios";
import InstructorProfile from "./InstructorProfile";

vi.mock("../../../../api/axios", () => ({ default: { get: vi.fn() } }));
vi.mock("../../../../redux/Intructor/teacherSlice", () => ({
  fetchTeacherById: () => ({ type: "fetch" }),
  updateTeacher: () => ({ type: "update" }),
}));

const name = { firstName: "Diya", lastName: "Shah" };
const selectedTeacher = {
  id: "t1",
  user: { _id: "u1", name, email: "diya@example.com", mobileNo: "9000000001", employeeId: "DSMI004" },
  teacherDetails: { name, areaOfExpertise: "Guitar", mode: "online", yearOfExperience: 1, createdAt: "2026-10-27T10:00:00Z" },
  studentCount: 3,
  averageRating: 4.8,
  courses: [],
  students: [],
  branches: [],
  weeklyAvailability: [{ _id: "w1", days: ["monday"], startTime: "17:00", endTime: "18:00" }],
  remunerations: [
    { _id: "r1", month: "2026-10", payStatus: "Paid", approvedAt: "2026-11-01", totalEarnings: 100 },
    { _id: "r2", month: "2026-11", approvedAt: "2026-12-01", totalEarnings: 200 },
  ],
};

const Search = () => <output>{useLocation().search}</output>;

const open = (entries) => {
  const store = configureStore({ reducer: () => ({ teachers: { selectedTeacher, loading: false, error: null } }) });
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={entries}>
          <Search />
          <Routes>
            <Route path="/i/:instructorId" element={<InstructorProfile />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
};
const dropdown = (current) => screen.getByRole("button", { name: `Section: ${current}` });

describe("instructor profile sections on phones", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("lists every section with its key fact, starting on Courses", () => {
    open(["/i/t1"]);
    fireEvent.click(dropdown("Courses"));
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual([
      "Courses0",
      "Schedule1 time slot",
      "Students3",
      "Reviews4.8 ★",
      "PayNov approved",
      "Documents",
      "About",
    ]);
    expect(screen.getByRole("menuitemradio", { checked: true })).toHaveTextContent("Courses");
  });

  it("switches section and keeps it in the URL", () => {
    open(["/i/t1"]);
    fireEvent.click(dropdown("Courses"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^Pay/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(dropdown("Pay")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("?section=pay");
    expect(screen.getByText("November 2026")).toBeInTheDocument();
  });

  it("opens the section named in a link, and the first one for an unknown name", () => {
    open(["/i/t1?section=about"]);
    expect(within(dropdown("About").closest("div")).getByText("DSMI004")).toBeInTheDocument();
    cleanup();
    open(["/i/t1?section=nope"]);
    expect(dropdown("Courses")).toBeInTheDocument();
  });

  it("loads documents only when they are opened, and says when that fails", async () => {
    axios.get.mockRejectedValue(new Error("Server down"));
    open(["/i/t1"]);
    expect(axios.get).not.toHaveBeenCalled();
    fireEvent.click(dropdown("Courses"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Documents" }));
    expect(await screen.findByText(/Could not load the documents/)).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith("/teachers/t1/documents");
  });
});
