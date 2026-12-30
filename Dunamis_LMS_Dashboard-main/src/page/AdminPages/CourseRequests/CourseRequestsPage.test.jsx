import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import Swal from "sweetalert2";
import courseRequests from "../../../redux/courseRequests/courseRequestSlice";
import CourseRequestsPage from "./CourseRequestsPage";

const request = (_id, firstName, status, createdAt, fields = {}) => ({
  _id,
  status,
  createdAt,
  requestType: "single",
  instructor: { userId: { name: { firstName, lastName: "Rao" }, email: `${firstName.toLowerCase()}@example.com` } },
  courses: [{ category: { _id: "music", name: "Music" }, subCategory: { name: "Guitar" }, status: status === "mixed" ? "approved" : status }],
  ...fields,
});
const REQUESTS = [
  request("1", "Asha", "pending", "2026-12-20T10:00:00Z"),
  request("2", "Bala", "approved", "2026-12-10T10:00:00Z"),
  request("3", "Chitra", "mixed", "2026-12-15T10:00:00Z", { requestType: "multiple" }),
  request("4", "Dev", "rejected", "2026-12-01T10:00:00Z"),
];

const json = (data) => Promise.resolve({ json: () => Promise.resolve({ success: true, data }) });
const list = () => within(screen.getByRole("list", { name: "Course requests" }));
const names = () => list().getAllByRole("button").map((button) => button.textContent);

describe("CourseRequestsPage", () => {
  beforeEach(async () => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn((url, { method } = {}) => {
      if (method === "PATCH") return json(request("1", "Asha", "approved", REQUESTS[0].createdAt));
      if (url.includes("/course/manage")) return json([
        { _id: "c1", name: "Guitar <b>Basics</b>", category: "music" },
        { _id: "c2", name: "Kathak", category: "dance" },
      ]);
      return json(REQUESTS);
    }));
    render(
      <Provider store={configureStore({ reducer: { courseRequests } })}>
        <MemoryRouter>
          <CourseRequestsPage />
        </MemoryRouter>
      </Provider>
    );
    await screen.findByRole("list", { name: "Course requests" });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("starts on what needs a review, newest first on the other tabs", () => {
    expect(names()).toEqual(["Asha Rao"]);
    fireEvent.click(screen.getByRole("tab", { name: "Reviewed (3)" }));
    expect(names()).toEqual(["Chitra Rao", "Bala Rao", "Dev Rao"]);
    fireEvent.click(screen.getByRole("tab", { name: "All (4)" }));
    expect(names()).toHaveLength(4);
  });

  it("filters by decision, and the decision never hides pending requests", () => {
    fireEvent.click(screen.getByRole("tab", { name: "Reviewed (3)" }));
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const sheet = within(screen.getByRole("dialog", { name: "Filter requests" }));
    fireEvent.click(sheet.getByRole("button", { name: "Partly approved" }));
    fireEvent.click(sheet.getByRole("button", { name: "Show 1 request" }));
    expect(names()).toEqual(["Chitra Rao"]);

    fireEvent.click(screen.getByRole("tab", { name: "Pending (1)" }));
    expect(names()).toEqual(["Asha Rao"]);
    expect(screen.queryByRole("button", { name: "Remove Partly approved" })).toBeNull();
  });

  it("approves into a course of the same category", async () => {
    const ask = vi.spyOn(Swal, "fire").mockResolvedValue({ isConfirmed: true, value: "c1" });
    fireEvent.click(list().getByRole("button", { name: "Asha Rao" }));
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => expect(screen.getByRole("tab", { name: "Pending (0)" })).toBeInTheDocument());
    expect([...ask.mock.calls[0][0].inputOptions]).toEqual([["c1", "Guitar <b>Basics</b>"]]);
    const [url, options] = fetch.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(url).toMatch(/\/course-requests\/1\/items\/0$/);
    expect(JSON.parse(options.body)).toEqual({ status: "approved", adminNotes: "", courseId: "c1" });
    expect(screen.getByText("Nothing to review right now.")).toBeInTheDocument();
  });
});
