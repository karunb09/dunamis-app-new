import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FiArrowUpRight,
  FiAward,
  FiBarChart2,
  FiBookOpen,
  FiCalendar,
  FiEdit3,
  FiFileText,
  FiMail,
  FiMapPin,
  FiMessageSquare,
  FiTrendingUp,
  FiUserCheck,
  FiUsers,
} from "react-icons/fi";
import { getStoredToken, sessionStateKey } from "../../utils/authSession";
import usePersistedState from "../../hooks/usePersistedState";
import AnimatedNumber from "../../components/AnimatedNumber";
import { hasPermission } from "../../utils/permissions";
import AdminHomeMobile from "./AdminHomeMobile";

const BASE_URL = import.meta.env.VITE_BASE_URL;

const ALL_QUICK_LINKS = [
  {
    title: "Today's Schedule",
    description: "See today's classes, demos, and who has checked in.",
    to: "/admin/schedule/today",
    permission: ["studentManagement", "instructorManagement", "adminManagement"],
    icon: FiCalendar,
    chip: "bg-emerald-100 text-emerald-600",
  },
  {
    title: "Courses",
    description: "Manage live course records, pricing, content, and media.",
    to: "/admin/course-management",
    permission: "courseManagement",
    icon: FiBookOpen,
    chip: "bg-orange-100 text-orange-600",
  },
  {
    title: "Students",
    description: "Review registered, demo, and enrolled student records.",
    to: "/admin/student-management",
    permission: "studentManagement",
    icon: FiUsers,
    chip: "bg-sky-100 text-sky-600",
  },
  {
    title: "Instructors",
    description: "Manage instructors and teacher applications.",
    to: "/admin/instructor-management",
    permission: "instructorManagement",
    icon: FiUserCheck,
    chip: "bg-purple-100 text-purple-600",
  },
  {
    title: "Offline Centres",
    description: "Maintain cities, zones, branches, and centre details.",
    to: "/admin/centers",
    permission: "offlineCenters",
    icon: FiMapPin,
    chip: "bg-teal-100 text-teal-600",
  },
  {
    title: "Website Content",
    description: "Edit FAQs, testimonials, and success stories.",
    to: "/admin/site-content",
    permission: "websiteContent",
    icon: FiEdit3,
    chip: "bg-amber-100 text-amber-600",
  },
  {
    title: "Enquiries",
    description: "Respond to website contact form submissions.",
    to: "/admin/enquiries",
    permission: "enquiries",
    icon: FiMessageSquare,
    chip: "bg-rose-100 text-rose-600",
  },
  {
    title: "Reports",
    description: "Monthly growth, revenue, funnel, and delivery insights.",
    to: "/admin/reports",
    permission: "reports",
    icon: FiBarChart2,
    chip: "bg-indigo-100 text-indigo-600",
  },
];

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

export default function AdminHomePage() {
  const { user } = useSelector((state) => state.auth);
  const firstName = user?.name?.firstName || "Admin";
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const quickLinks = useMemo(
    () => ALL_QUICK_LINKS.filter((link) => hasPermission(user, ...[].concat(link.permission))),
    [user]
  );

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The numbers count up on the first visit after signing in, then just show.
  const [counted, setCounted] = usePersistedState(sessionStateKey("homeCounted"), false);
  const [countUp] = useState(!counted);

  useEffect(() => {
    let isMounted = true;

    const loadSummary = async () => {
      try {
        setLoading(true);
        const token = getStoredToken();
        const response = await axios.get(`${BASE_URL}/dashboard/admin-summary`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          withCredentials: true,
        });

        if (isMounted) {
          setSummary(response.data?.data || {});
          setError("");
          setCounted(true);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.response?.data?.message || err.message);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadSummary();

    return () => {
      isMounted = false;
    };
  }, [setCounted]);

  const metrics = useMemo(
    () => [
      {
        key: "totalStudents",
        shortLabel: "Students",
        to: "/admin/student-management",
        permission: "studentManagement",
        label: "Total Students",
        value: summary?.totalStudents ?? 0,
        icon: FiUsers,
        chip: "from-[#FF6B35] to-amber-400",
      },
      {
        key: "activeCourses",
        shortLabel: "Courses",
        to: "/admin/course-management",
        permission: "courseManagement",
        label: "Active Courses",
        value: summary?.activeCourses ?? 0,
        icon: FiBookOpen,
        chip: "from-teal-500 to-emerald-400",
      },
      {
        key: "totalInstructors",
        shortLabel: "Instructors",
        to: "/admin/instructor-management",
        permission: "instructorManagement",
        label: "Instructors",
        value: summary?.totalInstructors ?? 0,
        icon: FiAward,
        chip: "from-purple-500 to-fuchsia-400",
      },
      {
        key: "revenue",
        to: "/admin/financials",
        permission: "financials",
        label: "Revenue",
        value: summary?.revenue ?? 0,
        format: formatCurrency,
        icon: FiTrendingUp,
        chip: "from-emerald-500 to-lime-400",
      },
      {
        key: "newEnquiries",
        hint: "Website messages to answer",
        to: "/admin/enquiries",
        permission: "enquiries",
        label: "New Enquiries",
        value: summary?.newEnquiries ?? 0,
        icon: FiMail,
        chip: "from-sky-500 to-cyan-400",
      },
      {
        key: "pendingApplications",
        hint: "People who applied to teach",
        to: "/admin/instructor-management?tab=Applications",
        permission: "instructorManagement",
        label: "Pending Applications",
        value: summary?.pendingApplications ?? 0,
        icon: FiFileText,
        chip: "from-amber-500 to-yellow-400",
      },
      {
        key: "bookedDemos",
        hint: "Result not marked yet",
        to: "/admin/student-management?tab=Demo+Students",
        permission: "studentManagement",
        label: "Booked Demos",
        value: summary?.bookedDemos ?? 0,
        icon: FiCalendar,
        chip: "from-rose-500 to-pink-400",
      },
      {
        key: "activeBranches",
        shortLabel: "Branches",
        to: "/admin/centers",
        permission: "offlineCenters",
        label: "Active Branches",
        value: summary?.activeBranches ?? 0,
        icon: FiMapPin,
        chip: "from-indigo-500 to-violet-400",
      },
    ]
      .filter((metric) => summary?.[metric.key] !== null)
      .map(({ to, permission, ...metric }) => ({
        ...metric,
        to: hasPermission(user, permission) ? to : null,
      })),
    [summary, user]
  );

  return (
    <main className="w-full flex-1 from-[#fff4ec] via-[#fffaf6] to-white sm:overflow-y-auto sm:bg-linear-to-b">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6 sm:p-4 lg:space-y-8 lg:p-6">
        <section className="relative isolate hidden overflow-hidden rounded-[30px] bg-linear-to-br from-[#0f172a] via-[#1e1b3a] to-[#3b1d0f] px-8 py-10 text-white sm:block">
          <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-[#FF6B35]/30 blur-3xl motion-safe:animate-drift" />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-[#47c9c4]/20 blur-3xl motion-safe:animate-drift"
            style={{ animationDuration: "18s", animationDelay: "-6s" }}
          />
          <div
            className="pointer-events-none absolute left-6 top-4 h-24 w-24 rounded-full bg-[#a855f7]/25 blur-2xl motion-safe:animate-drift"
            style={{ animationDuration: "11s", animationDelay: "-3s" }}
          />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80 ring-1 ring-white/15 motion-safe:animate-fade-in-up">
              <FiCalendar className="text-orange-300" />
              {today}
            </span>
            <h2
              className="mt-4 text-3xl font-bold motion-safe:animate-fade-in-up"
              style={{ animationDelay: "80ms" }}
            >
              Welcome back, {firstName}!
            </h2>
            <p
              className="mt-2 max-w-xl text-sm leading-6 text-white/60 motion-safe:animate-fade-in-up"
              style={{ animationDelay: "160ms" }}
            >
              Here's a live snapshot of students, courses, revenue, and activity
              across Dunamis.
            </p>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <AdminHomeMobile
          firstName={firstName}
          today={today}
          metrics={metrics}
          quickLinks={quickLinks}
          loading={loading}
          failed={Boolean(error)}
          countUp={countUp}
        />

        <div className="hidden flex-col gap-6 sm:flex lg:gap-8">
          <section className="order-1 lg:order-2">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">
                Quick access
              </p>
              <h3 className="mt-1 text-lg font-semibold text-gray-900">
                Live Management Areas
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              {quickLinks.map(({ icon: Icon, ...item }, index) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group relative rounded-3xl border border-orange-100/70 bg-white/80 p-5 shadow-xs backdrop-blur-sm transition duration-300 ease-out-expo hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg motion-safe:animate-fade-in-up"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <FiArrowUpRight className="absolute right-4 top-4 text-slate-300 transition duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#FF6B35]" />
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl transition-transform duration-300 ease-out-expo group-hover:-rotate-6 group-hover:scale-110 ${item.chip}`}
                  >
                    <Icon size={18} />
                  </span>
                  <h4 className="mt-3 text-base font-semibold text-gray-900">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-sm leading-6 text-gray-500">
                    {item.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          <section className="order-2 lg:order-1">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">
                Overview
              </p>
              <h3 className="mt-1 text-lg font-semibold text-gray-900">
                Today's Snapshot
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {metrics.map(({ icon: Icon, format, key, ...metric }, index) => (
                <div
                  key={key}
                  className="group rounded-3xl border border-white bg-white/80 p-5 shadow-xs backdrop-blur-sm transition duration-300 ease-out-expo hover:shadow-md motion-safe:animate-fade-in-up"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-gray-500">{metric.label}</p>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-white shadow-xs transition-transform duration-300 ease-out-expo group-hover:scale-110 ${metric.chip}`}
                    >
                      <Icon size={15} />
                    </span>
                  </div>
                  {loading ? (
                    <div className="mt-3 h-7 w-20 animate-pulse rounded-lg bg-slate-100" />
                  ) : (
                    <p className="mt-2 truncate text-2xl font-bold tabular-nums text-gray-900">
                      <AnimatedNumber value={metric.value} format={format} countUp={countUp} />
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
