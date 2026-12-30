import { useDispatch, useSelector } from "react-redux";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaCopy, FaBook, FaTrash, FaLayerGroup, FaRegClock, FaStream, FaEdit } from "react-icons/fa";
import toast from "react-hot-toast";
import { deleteContent, fetchAllContent } from "../../redux/Content/ContentSlice";
import Swal from "sweetalert2";
import IconTabBar from "../../components/IconTabBar";
import PageHero from "../../components/PageHero";
import PageTabBar from "../../components/PageTabBar";
import PhoneRow from "../../components/cards/PhoneRow";
import ListToolbar from "../../components/filters/ListToolbar";
import usePersistedState from "../../hooks/usePersistedState";
import { sessionStateKey } from "../../utils/authSession";

const TABS = [
  { id: "Active", label: "Active", icon: FaStream },
  { id: "Drafts", label: "Drafts", icon: FaRegClock },
];
const SORT_OPTIONS = [
  { value: "title-asc", label: "Name A-Z" },
  { value: "title-desc", label: "Name Z-A" },
  { value: "date-asc", label: "Oldest First" },
  { value: "date-desc", label: "Newest First" },
];

const ContentManagementPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { contentList, loading, error, listStatus } = useSelector((state) => state.content);
  const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("contentSearch"), "");
  const [activeTab, setActiveTab] = usePersistedState(sessionStateKey("contentTab"), "Active");
  const [sortOption, setSortOption] = usePersistedState(sessionStateKey("contentSort"), "title-asc");

  const [filters, setFilters] = usePersistedState(sessionStateKey("contentFilters"), {
    category: "",
    subcategory: "",
    minModules: "",
  });

  const contentStats = {
    total: contentList?.length || 0,
    active: contentList?.filter((content) => content.status === "published").length || 0,
    drafts: contentList?.filter((content) => content.status !== "published").length || 0,
    modules:
      contentList?.reduce(
        (sum, content) => sum + (content.modules?.length || 0),
        0
      ) || 0,
  };

  useEffect(() => {
    if (listStatus === "idle") dispatch(fetchAllContent());
  }, [listStatus, dispatch]);

  const allCategories = [...new Set(contentList.map((c) => c.category?.name).filter(Boolean))].sort();
  const subcategories = [
    ...new Set(
      contentList
        .filter((c) => c.category?.name === filters.category)
        .map((c) => c.subCategory?.name)
        .filter(Boolean)
    ),
  ].sort();

  const filterFields = [
    { key: "category", label: "Category", options: allCategories },
    ...(filters.category ? [{ key: "subcategory", label: "Subcategory", options: subcategories }] : []),
    { key: "minModules", label: "Minimum modules", type: "number", tag: (value) => `${value}+ modules` },
  ];

  const onFiltersChange = (changed) =>
    setFilters((prev) => ({
      ...prev,
      ...("category" in changed ? { subcategory: "" } : {}),
      ...changed,
    }));

  // Filtering
  const filteredContents = Array.isArray(contentList)
    ? contentList.filter((content) => {
      const isPublished = content.status === "published";

      if (activeTab === "Active" && !isPublished) return false;
      if (activeTab === "Drafts" && isPublished) return false;

      const title = content?.courseName ?? "";
      if (!title.toLowerCase().includes(searchTerm.toLowerCase())) return false;

      if (filters.category && content.category?.name !== filters.category) return false;
      if (filters.subcategory && content.subCategory?.name !== filters.subcategory) return false;
      if (filters.minModules && (content.modules?.length || 0) < Number(filters.minModules)) return false;

      return true;
    })
    : [];

  // Sorting
  const sortedContents = [...filteredContents].sort((a, b) => {
    switch (sortOption) {
      case "title-asc":
        return (a.courseName || "").localeCompare(b.courseName || "");
      case "title-desc":
        return (b.courseName || "").localeCompare(a.courseName || "");
      case "date-asc":
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      case "date-desc":
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      default:
        return 0;
    }
  });

  const getCategoryStyle = (category) => {
    if (!category) return { class: "bg-gray-100 text-gray-800", icon: "✦" };
    return {
      class: "bg-gray-100 text-gray-800",
      icon: category.icon || "✦",
    };
  };

  const handleDelete = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        dispatch(deleteContent(id))
          .unwrap()
          .then(() => {
            Swal.fire({
              title: "Deleted!",
              text: "Your Content has been deleted.",
              icon: "success",
            });
            toast.success("Content deleted successfully");
            dispatch(fetchAllContent());
          })
          .catch((error) => {
            toast.error("Failed to delete content: " + error);
          });
      }
    });
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard!");
  };

  return (
    <div className="min-h-screen sm:bg-[#f5f7fb] sm:p-4 md:p-6">
      <PageHero
        eyebrow="Learning Management"
        title="Content"
        summary={`${contentStats.total} total · ${contentStats.modules} modules`}
        description="Build and curate course content, modules, categories, and publishing readiness."
        gradient="from-[#0f172a] via-[#1e3a5f] to-[#0f766e]"
        actionLabel="Add Content"
        onAction={() => navigate("/admin/content/create")}
        stats={[
          { label: "Total", value: contentStats.total, icon: <FaLayerGroup /> },
          { label: "Active", value: contentStats.active, icon: <FaStream /> },
          { label: "Drafts", value: contentStats.drafts, icon: <FaRegClock /> },
          { label: "Modules", value: contentStats.modules, icon: <FaBook /> },
        ]}
      />

      {/* Tabs */}
      <div className="mb-4 hidden sm:block">
        <IconTabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>
      <div className="mb-3 sm:hidden">
        <PageTabBar
          tabs={[
            { id: "Active", label: `Active (${contentStats.active})` },
            { id: "Drafts", label: `Drafts (${contentStats.drafts})` },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <ListToolbar
        nouns={["content item", "content items"]}
        count={sortedContents.length}
        search={searchTerm}
        onSearchChange={setSearchTerm}
        sortOptions={SORT_OPTIONS}
        sort={sortOption}
        onSortChange={setSortOption}
        fields={filterFields}
        filters={filters}
        onFiltersChange={onFiltersChange}
      />

      {/* Content Grid */}
      {loading && !contentList.length ? (
        <div>Loading...</div>
      ) : error ? (
        <div className="text-red-500">{error}</div>
      ) : sortedContents.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          No content found.
        </p>
      ) : (
        <>
        <ul aria-label="Content" className="space-y-2.5 sm:hidden">
          {sortedContents.map((course) => (
            <PhoneRow
              key={course._id}
              to={`/admin/content/details/${course._id}`}
              title={course.courseName}
              subtitle={[course.category?.name || "Uncategorized", course.subCategory?.name].filter(Boolean).join(" · ")}
              media={
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-xl text-teal-700">
                  {getCategoryStyle(course.category).icon}
                </span>
              }
              menuItems={[
                { label: "Edit", icon: <FaEdit />, onClick: () => navigate(`/admin/content/edit/${course._id}`) },
                { label: "Copy ID", icon: <FaCopy />, onClick: () => copyToClipboard(course._id) },
                { label: "Delete", icon: <FaTrash />, danger: true, onClick: () => handleDelete(course._id) },
              ]}
            >
              <span>{course.modules?.length || 0} modules</span>
            </PhoneRow>
          ))}
        </ul>
        <div className="hidden grid-cols-cards gap-6 sm:grid">
          {sortedContents.map((course) => {
            const categoryObj = course.category || { name: "Uncategorized", icon: "✦" };
            const style = getCategoryStyle(categoryObj);

            return (
              <Link to={`/admin/content/details/${course._id}`} key={course._id} className="block">
                <div className="group h-full overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-1 hover:shadow-xl flex flex-col">
                  <div className="flex flex-col items-start">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${style.class}`}
                    >
                      {style.icon} {categoryObj.name || "Uncategorized"}
                    </span>
                    <h3 className="text-xl font-semibold text-gray-950 mt-4">{course.courseName}</h3>
                  </div>
                  <p className="text-sm text-gray-600 mt-2 grow line-clamp-3">
                    {course.courseDescription || "No description provided."}
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-gray-600">
                    <div className="rounded-2xl bg-slate-50 p-3">
                      <p className="font-medium text-gray-900">Modules</p>
                      <p className="mt-1 flex items-center gap-2">
                        <FaBook /> {course.modules?.length || 0}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3">
                      <p className="font-medium text-gray-900">Status</p>
                      <p className="mt-1 capitalize">{course.status || "draft"}</p>
                    </div>
                  </div>
                  <div className="flex justify-between items-center mt-5 pt-4 border-t border-gray-100">
                    <span className="text-xs text-gray-400">
                      ID: {course._id?.slice(-6)}
                    </span>
                    <div className="flex items-center gap-2 text-gray-500 text-sm">
                      <button
                        className="rounded-full border border-gray-200 p-2 transition hover:bg-gray-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          copyToClipboard(course._id);
                        }}
                        aria-label="Copy content ID"
                      >
                        <FaCopy />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          navigate(`/admin/content/edit/${course._id}`);
                        }}
                        className="rounded-full border border-gray-200 p-2 text-gray-700 transition hover:bg-gray-100"
                        aria-label="Edit content"
                      >
                        <FaEdit />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleDelete(course._id);
                        }}
                        className="rounded-full border border-red-100 p-2 text-red-500 transition hover:bg-red-50"
                        aria-label="Delete content"
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
};

export default ContentManagementPage;
