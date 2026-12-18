import React, { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { toast } from "react-hot-toast";
import { FiCheckCircle, FiLogIn, FiMapPin } from "react-icons/fi";
import { useCheckIn, useCheckOut, useMyCheckInToday } from "../../../hooks/useCheckIns";
import { formatDuration, formatTime } from "../../../utils/checkInFormat";
import VisitFlags, { Pill } from "../../../components/checkIns/VisitFlags";
import {
  BranchOption,
  EmptyBox,
  LoadError,
  LoadingBlocks,
  LocationStrip,
  OpenVisitCard,
  RefusalBanner,
} from "../../../components/checkIns/CheckInParts";
import { nearestInsideId, useLiveFix, useNow } from "../../../components/checkIns/checkInHooks";

const classState = (cls, now) => {
  if (cls.coveredBy) return { tone: "emerald", label: "Checked in" };
  if (now >= new Date(cls.endAt).getTime()) return { tone: "rose", label: "No check-in" };
  if (now >= new Date(cls.startAt).getTime()) return { tone: "rose", label: "Not checked in" };
  return { tone: "slate", label: `Starts ${formatTime(cls.startAt)}` };
};

const classLabel = (cls) =>
  `${formatTime(cls.startAt)} – ${formatTime(cls.endAt)} · ${cls.courseName}${
    cls.slotType === "demo" ? " (demo)" : ""
  }`;

const NextClassPill = ({ branch, now }) => {
  const next = branch.classes.find((cls) => new Date(cls.endAt).getTime() > now);
  return next ? (
    <Pill tone="slate">Next: {classLabel(next)}</Pill>
  ) : (
    <Pill tone="slate">{branch.classes.length ? "Today's classes are over" : "No class here today"}</Pill>
  );
};

const lastStartedEnd = (classes, at) => {
  const started = classes.filter((cls) => new Date(cls.startAt).getTime() < at);
  return started.length ? Math.max(...started.map((cls) => new Date(cls.endAt).getTime())) : null;
};

const TodayPanel = () => {
  const { data, isLoading, isError, error, refetch } = useMyCheckInToday();
  const checkInMutation = useCheckIn();
  const checkOutMutation = useCheckOut();
  const now = useNow();
  const [selectedId, setSelectedId] = useState(null);
  const [refusal, setRefusal] = useState(null);

  const branches = useMemo(() => data?.branches || [], [data]);
  const hasBranches = branches.length > 0;
  const { fix, fixError, locating, firstReading, locate } = useLiveFix(hasBranches);
  const openVisit = data?.openVisit || null;

  // Where they physically are wins; otherwise the branch with a class still to
  // come; otherwise the first one.
  const defaultId = useMemo(() => {
    const nearest = nearestInsideId(branches, fix);
    if (nearest) return nearest;
    const upcoming = branches.find((branch) =>
      branch.classes.some((cls) => !cls.coveredBy && new Date(cls.endAt).getTime() > now)
    );
    return (upcoming || branches[0])?._id || null;
  }, [branches, fix, now]);

  const branch = branches.find((b) => b._id === (selectedId || defaultId)) || null;
  const busy = locating || checkInMutation.isPending || checkOutMutation.isPending;

  const freshFix = async () => {
    try {
      return await locate();
    } catch (err) {
      toast.error(err.message);
      return null;
    }
  };

  const showRefusal = (err) => {
    setRefusal(err.details?.distanceM != null || err.details?.accuracyM != null ? err.message : null);
    toast.error(err.message);
  };

  const handleCheckIn = async () => {
    if (!branch) return;
    const { isConfirmed } = await Swal.fire({
      title: `Check in at ${branch.branchName}?`,
      text: "Your time and location are recorded now and can't be changed afterwards.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Check in",
      confirmButtonColor: "#FF6B35",
    });
    if (!isConfirmed) return;

    setRefusal(null);
    const reading = await freshFix();
    if (!reading) return;
    try {
      const { visit } = await checkInMutation.mutateAsync({ branchId: branch._id, ...reading });
      toast.success(
        visit.flags.lateCheckIn
          ? `Checked in at ${formatTime(visit.checkIn.at)} — ${visit.flags.lateByMinutes} min after your class started`
          : `Checked in at ${formatTime(visit.checkIn.at)}`
      );
    } catch (err) {
      showRefusal(err);
    }
  };

  const handleCheckOut = async () => {
    const tappedAt = Date.now();
    const lastEnd = lastStartedEnd(openVisit.classes, tappedAt);
    const early = lastEnd && tappedAt < lastEnd;
    const { isConfirmed } = await Swal.fire({
      title: `Check out of ${openVisit.branch.branchName}?`,
      text: early
        ? `Your class runs until ${formatTime(lastEnd)}. Checking out now is recorded as an early logout and can't be changed.`
        : "Your check-out time and location are recorded now and can't be changed afterwards.",
      icon: early ? "warning" : "question",
      showCancelButton: true,
      confirmButtonText: early ? "Check out early" : "Check out",
      confirmButtonColor: early ? "#e11d48" : "#059669",
    });
    if (!isConfirmed) return;

    setRefusal(null);
    const reading = await freshFix();
    if (!reading) return;
    try {
      const { visit } = await checkOutMutation.mutateAsync({ id: openVisit._id, ...reading });
      toast.success(`Checked out at ${formatTime(visit.checkOut.at)}`);
    } catch (err) {
      showRefusal(err);
    }
  };

  const runsUntil = openVisit ? lastStartedEnd(openVisit.classes, now) : null;

  if (isLoading) return <LoadingBlocks />;
  if (isError) {
    return <LoadError title="Could not load today's check-ins" error={error} onRetry={() => refetch()} />;
  }

  if (!hasBranches) {
    return data.mode === "offline" || data.mode === "hybrid" ? (
      <EmptyBox
        title="No centre linked to you yet"
        text="You're set up to teach at a centre, but the admin team hasn't linked you to a branch yet. Once they do, your branch and today's classes appear here with a Check in button."
      />
    ) : (
      <EmptyBox
        title="Nothing to check in to"
        text="Branch check-in is for instructors who teach at a centre. Your classes are online, so there's nothing to record here."
      />
    );
  }

  return (
    <div className="space-y-5">
      <LocationStrip
        fix={fix}
        locating={locating || firstReading}
        error={fixError}
        onRefresh={() => locate().catch(() => {})}
      />

      <RefusalBanner message={refusal} />

      {openVisit ? (
        <OpenVisitCard
          visit={openVisit}
          note={
            openVisit.flags.lateCheckIn &&
            `${openVisit.flags.lateByMinutes} min after your class started`
          }
          footnote={
            runsUntil && now < runsUntil
              ? `Your class runs until ${formatTime(runsUntil)} — checking out before then counts as an early logout.`
              : "Tap when you leave the branch. The time and your location are recorded when you tap."
          }
          onCheckOut={handleCheckOut}
          busy={busy}
        >
          {openVisit.classes.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-white/90">
              {openVisit.classes.map((cls) => (
                <li key={cls.slotId} className="flex items-center gap-2">
                  <FiCheckCircle className="shrink-0 text-white/70" />
                  {classLabel(cls)}
                </li>
              ))}
            </ul>
          )}
        </OpenVisitCard>
      ) : (
        <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Not checked in</p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">Where are you checking in?</h2>
          <p className="mt-1 text-sm text-slate-500">
            Pick the centre you're at. Your classes there today are linked to this check-in
            automatically — no need to choose a course.
          </p>
          <div className="mt-4 space-y-3">
            {branches.map((option) => (
              <BranchOption
                key={option._id}
                branch={option}
                fix={fix}
                selected={branch?._id === option._id}
                onSelect={setSelectedId}
              >
                <NextClassPill branch={option} now={now} />
              </BranchOption>
            ))}
          </div>
          <button
            type="button"
            onClick={handleCheckIn}
            disabled={!branch || busy}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6B35] px-5 py-4 text-base font-semibold text-white shadow-xs transition hover:bg-[#fd5a1f] active:scale-[0.97] disabled:opacity-60 sm:w-auto"
          >
            <FiLogIn />
            {checkInMutation.isPending
              ? "Checking in…"
              : locating
                ? "Reading location…"
                : `Check in${branch ? ` at ${branch.branchName}` : ""}`}
          </button>
          <p className="mt-3 text-xs text-slate-500">
            Tap when you arrive. Even a minute after your class starts counts as a late login.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-semibold text-slate-900">Today's classes</h3>
        <p className="text-xs text-slate-500">At the branches you teach from</p>
        <div className="mt-4 space-y-4">
          {branches.map((option) => (
            <div key={option._id}>
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <FiMapPin className="text-slate-400" />
                {option.branchName}
              </p>
              {option.classes.length ? (
                <ul className="mt-2 space-y-2">
                  {option.classes.map((cls) => {
                    const state = classState(cls, now);
                    return (
                      <li
                        key={cls.slotId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 px-3 py-2.5 text-sm"
                      >
                        <span className="text-slate-700">{classLabel(cls)}</span>
                        <Pill tone={state.tone}>{state.label}</Pill>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-400">No class here today.</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {data.visits.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">Today's record</h3>
          <p className="text-xs text-slate-500">Submitted check-ins can't be edited.</p>
          <ul className="mt-4 space-y-3">
            {data.visits.map((visit) => (
              <li key={visit._id} className="rounded-2xl border border-slate-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{visit.branch.branchName}</p>
                  <VisitFlags visit={visit} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  In {formatTime(visit.checkIn.at, { seconds: true })}
                  {" → "}
                  {visit.checkOut
                    ? `Out ${formatTime(visit.checkOut.at, { seconds: true })} · ${formatDuration(visit.minutesOnSite)}`
                    : visit.isOpen
                      ? "still checked in"
                      : "closed without a check-out"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default TodayPanel;
