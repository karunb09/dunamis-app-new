import React, { useState } from "react";
import { FaLayerGroup, FaTags, FaRegClock, FaEdit, FaTrash, FaCloudUploadAlt } from "react-icons/fa";
import { useCategoriesQuery, useUpdateCategory, useDeleteCategory } from "../../hooks/useCategories";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import IconTabBar from "../../components/IconTabBar";
import PageHero from "../../components/PageHero";
import PageTabBar from "../../components/PageTabBar";
import RowActionsMenu from "../../components/RowActionsMenu";
import PhoneRow from "../../components/cards/PhoneRow";
import ListToolbar from "../../components/filters/ListToolbar";
import usePersistedState from "../../hooks/usePersistedState";
import { sessionStateKey } from "../../utils/authSession";

const TABS = [
  { id: "Active", label: "Active", icon: FaTags },
  { id: "Drafts", label: "Drafts", icon: FaRegClock },
];
const SORT_OPTIONS = [
  { value: "name-asc", label: "Name A-Z" },
  { value: "name-desc", label: "Name Z-A" },
  { value: "date-asc", label: "Oldest First" },
  { value: "date-desc", label: "Newest First" },
];

const CategoryManagement = () => {
  const navigate = useNavigate();
  const { data: categoryData, isLoading, isError, error } = useCategoriesQuery();
  const updateCategoryMutation = useUpdateCategory();
  const deleteCategoryMutation = useDeleteCategory();
  const categories = categoryData?.categories || [];

  const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("categoriesSearch"), "");
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem("categoryTab") || "Active");
  const [sortOption, setSortOption] = usePersistedState(sessionStateKey("categoriesSort"), "name-asc");
  const [filters, setFilters] = usePersistedState(sessionStateKey("categoriesFilters"), {
    subcategory: "",
    dateFrom: "",
    dateTo: "",
  });

  const categoryStats = {
    total: categories?.length || 0,
    active: categories?.filter((category) => category.status === "published").length || 0,
    drafts: categories?.filter((category) => category.status === "draft").length || 0,
    subcategories:
      categories?.reduce(
        (sum, category) => sum + (category.subcategories?.length || 0),
        0
      ) || 0,
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    localStorage.setItem("categoryTab", tab);
  };

  const handleEdit = (category) => {
    navigate("/admin/add-category", { state: { category } });
  };

  const handleStatusToggle = (category) => {
    const newStatus = category.status === "draft" ? "published" : "draft";
    updateCategoryMutation
      .mutateAsync({ id: category._id, updatedData: { ...category, status: newStatus } })
      .then(() => toast.success(`Category status updated to ${newStatus}`))
      .catch((error) => toast.error("Failed to update category status:", error));
  };

  const handleDelete = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!"
    }).then((result) => {
      if (result.isConfirmed) {
        deleteCategoryMutation
          .mutateAsync(id)
          .then(() => {
            Swal.fire({
              title: "Deleted!",
              text: "Your category has been deleted.",
              icon: "success"
            });
            toast.success("Category deleted successfully");
          })
          .catch((error) => toast.error("Failed to delete category: " + error));
      }
    });
  };

  // Get all unique subcategories
  const allSubcategories = Array.from(
    new Set(categories.flatMap((cat) => (cat.subcategories || []).map((sub) => sub.name)))
  ).sort();

  // Filtered categories
  const filteredCategories = (categories || [])
    .filter((cat) => cat.name.toLowerCase().includes(searchTerm.toLowerCase()))
    .filter((cat) =>
      activeTab === "Active" ? cat.status === "published" : cat.status === "draft"
    )
    .filter((cat) => {
      if (filters.subcategory && !(cat.subcategories || []).some(sub => sub.name === filters.subcategory)) return false;
      if (filters.dateFrom && new Date(cat.createdAt) < new Date(filters.dateFrom)) return false;
      if (filters.dateTo && new Date(cat.createdAt) > new Date(`${filters.dateTo}T23:59:59`)) return false;
      return true;
    });

  // Sorted categories
  const sortedCategories = [...filteredCategories].sort((a, b) => {
    switch (sortOption) {
      case "name-asc":
        return (a.name || "").localeCompare(b.name || "");
      case "name-desc":
        return (b.name || "").localeCompare(a.name || "");
      case "date-asc":
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      case "date-desc":
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      default:
        return 0;
    }
  });

  const menuFor = (category) => [
    { label: "Edit", icon: <FaEdit />, onClick: () => handleEdit(category) },
    category.status === "draft"
      ? { label: "Publish", icon: <FaCloudUploadAlt />, onClick: () => handleStatusToggle(category) }
      : { label: "Move to drafts", icon: <FaRegClock />, onClick: () => handleStatusToggle(category) },
    { label: "Delete", icon: <FaTrash />, danger: true, onClick: () => handleDelete(category._id) },
  ];

  const categoryIcon = (category) =>
    category.icon?.startsWith("http") ? (
      <img src={category.icon} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-2xl object-cover" />
    ) : (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gray-100 text-xl text-gray-700">
        {category.icon || "✦"}
      </span>
    );

  if (isLoading) return <div>Loading categories...</div>;
  if (isError) return <div>Error: {error?.message}</div>;

  return (
    <div className="min-h-screen sm:bg-[#f6f3ee] sm:p-4 md:p-6">
      <PageHero
        eyebrow="Learning Management"
        title="Categories"
        summary={`${categoryStats.total} total · ${categoryStats.subcategories} subcategories`}
        description="Organize course families, subcategories, and publishing status from one clean workspace."
        gradient="from-[#181512] via-[#3d3026] to-[#8b5e34]"
        actionLabel="Add Category"
        onAction={() => navigate("/admin/add-category")}
        stats={[
          { label: "Total", value: categoryStats.total, icon: <FaLayerGroup /> },
          { label: "Active", value: categoryStats.active, icon: <FaTags /> },
          { label: "Drafts", value: categoryStats.drafts, icon: <FaRegClock /> },
          { label: "Subcategories", value: categoryStats.subcategories, icon: <FaLayerGroup /> },
        ]}
      />

      {/* Tabs */}
      <div className="mb-4 hidden sm:block">
        <IconTabBar tabs={TABS} activeTab={activeTab} onChange={handleTabChange} />
      </div>
      <div className="mb-3 sm:hidden">
        <PageTabBar
          tabs={[
            { id: "Active", label: `Active (${categoryStats.active})` },
            { id: "Drafts", label: `Drafts (${categoryStats.drafts})` },
          ]}
          activeTab={activeTab}
          onChange={handleTabChange}
        />
      </div>

      <ListToolbar
        nouns={["category", "categories"]}
        count={sortedCategories.length}
        search={searchTerm}
        onSearchChange={setSearchTerm}
        sortOptions={SORT_OPTIONS}
        sort={sortOption}
        onSortChange={setSortOption}
        fields={[
          { key: "subcategory", label: "Subcategory", options: allSubcategories },
          { keys: ["dateFrom", "dateTo"], label: "Created", type: "dates" },
        ]}
        filters={filters}
        onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
      />

      {/* Category Cards */}
      {sortedCategories.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          No categories found.
        </p>
      ) : (
        <>
        <ul aria-label="Categories" className="space-y-2.5 sm:hidden">
          {sortedCategories.map((category) => (
            <PhoneRow
              key={category._id}
              to="/admin/add-category"
              state={{ category }}
              title={category.name}
              subtitle={`${(category.subcategories || []).length} subcategories`}
              media={categoryIcon(category)}
              menuItems={menuFor(category)}
            >
              <span className="truncate">{(category.subcategories || []).map((sub) => sub.name).join(", ")}</span>
            </PhoneRow>
          ))}
        </ul>
        <div className="hidden grid-cols-cards gap-6 sm:grid">
          {sortedCategories.map((category) => (
            <div
              key={category._id}
              onClick={() => handleEdit(category)}
              className="group relative cursor-pointer overflow-hidden rounded-3xl border border-orange-100 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-1 hover:shadow-xl"
            >
              <div
                className="absolute inset-x-0 top-0 h-1.5"
                style={{ backgroundColor: category.color || "#111827" }}
              />
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2">
                  {categoryIcon(category)}
                  <div>
                    <span className="text-xs font-medium uppercase tracking-[0.18em] text-gray-400">Category</span>
                    <h3 className="text-lg font-semibold text-gray-950">{category.name}</h3>
                  </div>
                </div>
                <RowActionsMenu items={menuFor(category)} title={category.name} />
              </div>
              <div className="mb-4 flex items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${category.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  {category.status === "published" ? "Active" : "Draft"}
                </span>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
                  {(category.subcategories || []).length} subcategories
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(category.subcategories || []).slice(0, 6).map((sub, index) => (
                  <span key={index} className="rounded-full bg-[#f6f3ee] px-3 py-1 text-xs text-gray-700">
                    {sub.name}
                  </span>
                ))}
                {(category.subcategories || []).length > 6 && (
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                    +{category.subcategories.length - 6} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  );
};

export default CategoryManagement;
