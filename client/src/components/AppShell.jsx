import { useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { Outlet } from "react-router-dom";
import ApiStatus from "./ApiStatus.jsx";
import Breadcrumbs from "./Breadcrumbs.jsx";
import Sidebar from "./Sidebar.jsx";

export default function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuRef = useRef(null);
  const drawerRef = useRef(null);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const menu = menuRef.current;
    drawerRef.current?.querySelector("a, button")?.focus();
    function handleKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = [
        ...(drawerRef.current?.querySelectorAll("a[href], button:not([disabled])") ?? []),
      ];
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
        event.preventDefault();
        controls[0].focus();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      menu?.focus();
    };
  }, [drawerOpen]);

  return (
    <div className="flex min-h-screen bg-bg text-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-raised"
      >
        Skip to content
      </a>
      <div className="hidden md:flex">
        <Sidebar />
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <button
            type="button"
            className="absolute inset-0 animate-fade-in bg-navy/50 backdrop-blur-[2px]"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            ref={drawerRef}
            className="relative z-10 animate-fade-in shadow-raised"
            role="dialog"
            aria-label="Navigation"
            aria-modal="true"
          >
            <Sidebar drawer onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/80 md:px-8">
          <button
            ref={menuRef}
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm font-medium shadow-sm hover:bg-subtle md:hidden"
            aria-expanded={drawerOpen}
            aria-controls="mobile-navigation"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu aria-hidden="true" size={18} />
            Menu
          </button>
          <Breadcrumbs />
          <div className="ml-auto shrink-0">
            <ApiStatus />
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none md:px-8 md:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
