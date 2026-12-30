import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import axios from "axios";
import AdminHomePage from "./AdminHomePage";
import { clearAuthSession } from "../../utils/authSession";

vi.mock("axios");

const SUMMARY = {
  totalStudents: 66,
  activeCourses: 40,
  totalInstructors: 33,
  activeBranches: 17,
  newEnquiries: 0,
  pendingApplications: 6,
  bookedDemos: 20,
  revenue: 191701,
};

const renderHome = (permissions = ["allAccess"]) => {
  const user = { accountType: "admin", permissions, name: { firstName: "Asha" } };
  const store = configureStore({ reducer: { auth: () => ({ user }) } });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <AdminHomePage />
      </MemoryRouter>
    </Provider>
  );
};

const attention = async () => {
  const section = (await screen.findByText("Needs attention")).closest("section");
  await vi.waitFor(() => expect(section.querySelector(".animate-pulse")).toBeNull());
  return within(section);
};

describe("AdminHomePage on a phone", () => {
  beforeEach(() => {
    localStorage.clear();
    axios.get.mockResolvedValue({ data: { data: SUMMARY } });
  });

  it("links waiting items to the tab that handles them and leaves out empty ones", async () => {
    renderHome();
    const list = await attention();
    expect(list.getByText("Pending Applications").closest("a")).toHaveAttribute(
      "href",
      "/admin/instructor-management?tab=Applications"
    );
    expect(list.getByText("Booked Demos").closest("a")).toHaveAttribute(
      "href",
      "/admin/student-management?tab=Demo+Students"
    );
    expect(list.queryByText("New Enquiries")).toBeNull();
  });

  it("shows no link or revenue the admin has no permission for", async () => {
    axios.get.mockResolvedValue({ data: { data: { ...SUMMARY, revenue: null, pendingApplications: null } } });
    renderHome(["enquiries"]);
    const list = await attention();
    expect(list.getByText("Booked Demos").closest("a")).toBeNull();
    expect(screen.queryByText("Total revenue")).toBeNull();
    const manage = within(screen.getByRole("navigation", { name: "Manage" }));
    expect(manage.getAllByRole("link").map((link) => link.textContent)).toEqual(["Enquiries"]);
  });

  it("does not claim nothing is waiting when the summary fails to load", async () => {
    axios.get.mockRejectedValue(new Error("Network Error"));
    renderHome();
    expect(await screen.findByText("Network Error")).toBeInTheDocument();
    expect(screen.queryByText("Nothing is waiting for you right now.")).toBeNull();
    expect(screen.queryByText("Needs attention")).toBeNull();
  });

  it("counts the numbers up once per sign-in", async () => {
    // With no frames running, a number that counts up stays at its starting 0.
    const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    const revenueOnVisit = async () => {
      const { unmount } = renderHome();
      await attention();
      const text = screen.getByText("Total revenue").nextSibling.textContent;
      unmount();
      return text;
    };

    expect(await revenueOnVisit()).toBe("₹0");
    expect(await revenueOnVisit()).toBe("₹1,91,701");

    clearAuthSession();
    expect(await revenueOnVisit()).toBe("₹0");
    frames.mockRestore();
  });
});
