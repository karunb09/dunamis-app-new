import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useStudentById } from "../../../../hooks/useStudents";
import EnrolledStudentProfile from "./EnrolledStudentProfile";

vi.mock("../../../../hooks/useStudents", () => ({ useStudentById: vi.fn() }));
vi.mock("./EnrolledStudentsDetailTabs/OverviewTab", () => ({ default: () => <p>overview tab</p> }));
vi.mock("./EnrolledStudentsDetailTabs/CourseTab", () => ({ default: () => <p>courses tab</p> }));
vi.mock("./EnrolledStudentsDetailTabs/PaymentsTab", () => ({ default: () => <p>payments tab</p> }));

const due = { paymentType: "Installment", PaymentStatus: "completed", monthlyPaymentStatus: "pending", dueDate: "2026-12-01", courseType: "running", courseId: "c1" };
const student = {
  _id: "s1",
  userId: { name: { firstName: "Diya", lastName: "Shah" }, email: "diya@example.com", mobileNo: "9000000001", accountStatus: "active" },
  enrolledCourses: [{ status: "completed" }, { status: "in-progress" }, { status: "in-progress", active: false }],
  payments: [due],
};

const open = (url) => {
  useStudentById.mockReturnValue({ data: student, isLoading: false, error: null });
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/s/:id" element={<EnrolledStudentProfile />} />
      </Routes>
    </MemoryRouter>
  );
};
const dropdown = (current) => screen.getByRole("button", { name: `Section: ${current}` });

describe("student profile sections on phones", () => {
  afterEach(cleanup);

  it("starts on Overview and switches to Payments, showing what is outstanding", () => {
    open("/s/s1");
    expect(screen.getByText("overview tab")).toBeInTheDocument();
    fireEvent.click(dropdown("Overview"));
    const items = screen.getAllByRole("menuitemradio");
    expect(items).toHaveLength(9);
    expect(items[1]).toHaveTextContent("Courses2");
    expect(items[7]).toHaveTextContent("Payments1 outstanding");
    fireEvent.click(items[7]);
    expect(screen.getByText("payments tab")).toBeInTheDocument();
    expect(dropdown("Payments")).toBeInTheDocument();
  });

  it("shows contact details and completed courses under About", () => {
    open("/s/s1?section=about");
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:9000000001");
    expect(screen.getByText("Courses completed").nextSibling).toHaveTextContent("1");
  });
});
