import { Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import ComparePage from "./pages/ComparePage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ReportPage from "./pages/ReportPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<ComparePage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="comparisons/:id" element={<ReportPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
