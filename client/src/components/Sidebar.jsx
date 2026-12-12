import { ArrowLeftRight, BookOpen, History } from "lucide-react";
import { NavLink } from "react-router-dom";
import Logo from "./Logo.jsx";

const LINKS = [
  { to: "/", label: "Compare", hint: "New comparison", icon: ArrowLeftRight, end: true },
  { to: "/history", label: "History", hint: "Stored reports", icon: History, end: false },
];

/** Repository link shown in the footer. Set VITE_REPOSITORY_URL at build time; it is hidden when unset. */
const REPOSITORY_URL = import.meta.env.VITE_REPOSITORY_URL;

/**
 * Full sidebar in the phone drawer and on desktop. On tablets (768 to 1023 px) it collapses to
 * icons, as the blueprint requires; the labels return at 1024 px.
 */
export default function Sidebar({ onNavigate, drawer = false }) {
  const labelClass = drawer ? "" : "hidden lg:block";
  const widthClass = drawer ? "w-64" : "w-[68px] lg:w-64";
  return (
    <aside
      id={drawer ? "mobile-navigation" : undefined}
      className={`sticky top-0 flex h-screen ${widthClass} shrink-0 flex-col border-r border-navy-line bg-navy text-white`}
    >
      <div
        className={`flex h-16 items-center gap-3 border-b border-navy-line ${drawer ? "px-5" : "justify-center px-3 lg:justify-start lg:px-5"}`}
      >
        <Logo size={30} />
        <div className={labelClass}>
          <p className="text-[15px] font-semibold leading-tight tracking-tight">SpecDiff</p>
          <p className="text-[11px] leading-tight text-navy-text">API contract intelligence</p>
        </div>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1 px-3 py-4">
        <p
          className={`px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A99B4] ${labelClass}`}
        >
          Workspace
        </p>
        {LINKS.map(({ to, label, hint, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            aria-label={label}
            title={label}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                drawer ? "" : "justify-center lg:justify-start"
              } ${
                isActive
                  ? "bg-white/10 text-white"
                  : "text-navy-text hover:bg-white/[0.06] hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r bg-[#818CF8]"
                  />
                ) : null}
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                    isActive ? "bg-primary text-white" : "bg-white/5 text-navy-text"
                  }`}
                >
                  <Icon aria-hidden="true" size={17} />
                </span>
                <span className={`${labelClass} min-w-0`}>
                  <span className="block leading-tight">{label}</span>
                  <span className="block text-[11px] font-normal leading-tight text-[#8A99B4]">
                    {hint}
                  </span>
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className={`mt-auto border-t border-navy-line px-5 py-4 ${labelClass}`}>
        <p className="text-[11px] leading-relaxed text-[#8A99B4]">
          OpenAPI 3.0 contracts · deterministic rule engine
        </p>
        {REPOSITORY_URL ? (
          <a
            href={REPOSITORY_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-navy-text hover:text-white"
          >
            <BookOpen aria-hidden="true" size={13} />
            GitHub repository
          </a>
        ) : null}
      </div>
    </aside>
  );
}
