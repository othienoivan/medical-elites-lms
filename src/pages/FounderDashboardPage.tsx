import { Navigate } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import PlatformDashboardPage from "./platform/PlatformDashboardPage";

const founderEmail = (
  import.meta.env.VITE_FOUNDER_EMAIL || "admin@medicalelites.org"
).trim().toLowerCase();

export default function FounderDashboardPage() {
  const { currentUser, userProfile, loading } = useAuth();
  if (loading) return <div className="p-8 text-center">Checking founder access…</div>;
  // Preserve the previous founder-only restriction, before privileged data loads.
  if (!currentUser || currentUser.email?.toLowerCase() !== founderEmail || userProfile?.role !== "admin") {
    return <Navigate to="/unauthorized?reason=founder" replace />;
  }
  return <PlatformDashboardPage founder displayName={userProfile.fullName?.split(" ")[0] || "Founder"}/>;
}
