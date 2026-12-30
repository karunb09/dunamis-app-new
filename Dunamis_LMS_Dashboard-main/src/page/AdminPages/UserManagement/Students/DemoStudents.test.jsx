import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import axios from "axios";
import Swal from "sweetalert2";
import demoBookings from "../../../../redux/DemoBooking/DemoBookingSlice";
import DemoStudents from "./DemoStudents";

const booking = (_id, firstName, demoStatus, fields = {}) => ({
  _id,
  demoStatus,
  enrollmentStatus: "Not Enrolled",
  followUp: "Pending",
  deliveryMode: "online",
  lead: { firstName, lastName: "Rao", email: `${firstName.toLowerCase()}@example.com`, phone: "9000000001" },
  courseId: { _id: "c1", name: "Guitar Basics", mode: "online" },
  teacherId: { _id: "t1", userId: { name: { firstName: "Sanjay", lastName: "Rathore" } } },
  slotId: { _id: `s${_id}`, date: "2020-11-27T18:30:00.000Z", startTime: "10:00", endTime: "10:20" },
  createdAt: "2020-11-19T10:00:00.000Z",
  ...fields,
});
const BOOKINGS = [
  booking("1", "Asha", "Attended", { teacherFeedback: "Good rhythm" }),
  booking("2", "Bala", "Booked"),
  booking("3", "Chitra", "Cancelled", { cancelReason: "Moved city" }),
];

const rows = () => within(screen.getByRole("list", { name: "Demos" }));
const openPanel = (name) => fireEvent.click(rows().getByRole("button", { name }));
const button = (name) => screen.getByRole("button", { name });

describe("DemoStudents", () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.spyOn(axios, "get").mockResolvedValue({ data: BOOKINGS });
    // Like the server: bare ids, nothing populated.
    vi.spyOn(axios, "put").mockImplementation((url, changes) =>
      Promise.resolve({ data: { booking: { ...BOOKINGS[1], courseId: "c1", teacherId: "t1", slotId: "s2", ...changes } } })
    );
    render(
      <Provider store={configureStore({ reducer: { demoBookings } })}>
        <DemoStudents />
      </Provider>
    );
    await screen.findByRole("list", { name: "Demos" });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the India date and flags feedback nobody has followed up", () => {
    const row = rows().getByRole("button", { name: "Asha Rao" }).closest("li");
    expect(row).toHaveTextContent("28 Nov");
    expect(row).toHaveTextContent("Follow up");
    expect(rows().getByRole("button", { name: "Bala Rao" }).closest("li")).not.toHaveTextContent("Follow up");
  });

  it("saves every edit in one request and keeps the course and instructor afterwards", async () => {
    openPanel("Bala Rao");
    expect(button("Save changes")).toBeDisabled();
    fireEvent.click(button("Attended"));
    fireEvent.click(button("Contacted"));
    fireEvent.change(screen.getByLabelText("Response"), { target: { value: " Will join in January " } });
    expect(axios.put).not.toHaveBeenCalled();
    fireEvent.click(button("Save changes"));

    await waitFor(() => expect(rows().getByRole("button", { name: "Bala Rao" }).closest("li")).toHaveTextContent("Attended"));
    expect(axios.put).toHaveBeenCalledTimes(1);
    expect(axios.put.mock.calls[0][1]).toEqual({ demoStatus: "Attended", followUp: "Contacted", response: "Will join in January" });
    expect(rows().getByRole("button", { name: "Bala Rao" }).closest("li")).toHaveTextContent("Guitar Basics");
    openPanel("Bala Rao");
    expect(screen.getAllByText("Sanjay Rathore").length).toBeGreaterThan(0);
  });

  it("asks before dropping unsaved edits, and refuses a link that is not https", async () => {
    const ask = vi.spyOn(Swal, "fire").mockResolvedValue({ isConfirmed: false });
    openPanel("Bala Rao");
    fireEvent.change(screen.getByLabelText("Class link"), { target: { value: "meet.google.com/abc" } });
    fireEvent.click(button("Save changes"));
    expect(axios.put).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText("Class link")).toHaveValue("meet.google.com/abc");
    expect(button("Save changes")).toBeEnabled();
  });

  it("does not offer a status change on a cancelled demo", () => {
    openPanel("Chitra Rao");
    expect(screen.getByText(/Reason: Moved city/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Demo status" })).toBeNull();
    expect(screen.getByRole("group", { name: "Follow-up" })).toBeInTheDocument();
  });
});
