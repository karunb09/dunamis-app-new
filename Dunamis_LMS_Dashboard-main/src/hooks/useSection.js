import { useSearchParams } from "react-router-dom";

// The open section of a profile, kept in the URL (`?section=id`) so a refresh or a shared link
// opens the same one. "about" exists only below md; the wide layout shows the first tab instead.
const useSection = (tabs) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const section = searchParams.get("section");
  const activeTab = (tabs.find((tab) => tab.id === section) || tabs[0]).id;

  return {
    activeTab,
    section: section === "about" ? section : activeTab,
    openSection: (id) => setSearchParams({ section: id }, { replace: true }),
  };
};

export default useSection;
