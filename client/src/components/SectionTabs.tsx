import { Link, useLocation } from "react-router-dom";
import { primaryButton, secondaryButton } from "../admin/ui";
import { onPath, type NavTab } from "./navTabs";

/** Birlashgan bo'lim sahifalari ustidagi yorliqlar (menyuda bitta band). */
export default function SectionTabs({ tabs }: { tabs: NavTab[] | null }) {
  const { pathname } = useLocation();
  if (!tabs) return null;
  // Eng uzun mos yo'l faol (masalan `/exam` va `/exam/events` birga bo'lsa).
  const active = tabs.filter((tab) => onPath(pathname, tab.path)).sort((a, b) => b.path.length - a.path.length)[0]?.path;
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Bölim sahifalari">
      {tabs.map((tab) => (
        <Link key={tab.path} to={tab.path} aria-current={tab.path === active ? "page" : undefined} className={tab.path === active ? primaryButton : secondaryButton}>{tab.label}</Link>
      ))}
    </nav>
  );
}
