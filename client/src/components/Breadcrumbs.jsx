import { ChevronRight } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

function crumbsFor(pathname) {
  if (pathname === "/") return [{ label: "Compare" }];
  if (pathname.startsWith("/history")) return [{ label: "History" }];
  if (pathname.startsWith("/comparisons/"))
    return [{ label: "History", to: "/history" }, { label: "Comparison report" }];
  return [{ label: "Page not found" }];
}

export default function Breadcrumbs() {
  const { pathname } = useLocation();
  const crumbs = crumbsFor(pathname);
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 sm:block">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        <li className="hidden text-faint sm:block">SpecDiff</li>
        {crumbs.map((crumb, index) => (
          <li key={crumb.label} className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              aria-hidden="true"
              size={14}
              className={`shrink-0 text-faint ${index === 0 ? "hidden sm:block" : ""}`}
            />
            {crumb.to ? (
              <Link to={crumb.to} className="truncate text-muted hover:text-text hover:underline">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium text-text">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
