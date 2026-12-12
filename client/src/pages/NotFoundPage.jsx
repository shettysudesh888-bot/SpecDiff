import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/States.jsx";
import { btnPrimary } from "../lib/ui.js";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl" role="alert">
      <EmptyState
        icon={Compass}
        title="That page does not exist."
        message="Check the address, or start a new comparison."
        action={
          <Link to="/" className={btnPrimary}>
            Go to Compare
          </Link>
        }
      />
    </div>
  );
}
