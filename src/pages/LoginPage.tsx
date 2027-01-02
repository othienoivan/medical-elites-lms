import { ShieldCheck, Stethoscope, UserCog } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import PublicLayout from "../components/layout/PublicLayout";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Logo from "../components/ui/Logo";
import { loginUser, logoutUser, resetPassword } from "../firebase/auth";
import useAuth from "../hooks/useAuth";
import type { UserRole } from "../models/User";
import { getFirebaseErrorMessage } from "../utils/firebaseErrorMessage";
import { safeInternalRedirect } from "../utils/safeRedirect";

type PortalRole = UserRole;

const portals: { role: PortalRole; title: string; description: string; icon: React.ElementType }[] = [
  { role: "student", title: "Student", description: "Learning, assessments, attendance, finance, and AI support.", icon: Stethoscope },
  { role: "tutor", title: "Tutor", description: "Teaching, assessment, marking, analytics, and supervision.", icon: ShieldCheck },
  { role: "admin", title: "Administrator", description: "Institutional oversight, users, finance, and system management.", icon: UserCog },
];

function isPortalRole(value: string | null): value is PortalRole {
  return value === "student" || value === "tutor" || value === "admin";
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, userProfile, profileError, loading: authLoading } = useAuth();

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const initialRole = isPortalRole(searchParams.get("role")) ? searchParams.get("role") as PortalRole : "student";
  const returnPath = safeInternalRedirect(searchParams.get("redirect"), "");
  const [selectedRole, setSelectedRole] = useState<PortalRole>(initialRole);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() =>
    searchParams.get("status") === "pending"
      ? "Your tutor registration request was submitted and is awaiting administrator approval."
      : ""
  );
  const [loading, setLoading] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [passwordResetMessage, setPasswordResetMessage] = useState("");

  useEffect(() => {
    if (returnPath) sessionStorage.setItem("redirectAfterLogin", returnPath);
  }, [returnPath]);

  useEffect(() => {
    async function finishLogin() {
      if (authLoading || !currentUser || !userProfile) return;

      if (
        selectedRole === "tutor" &&
        userProfile.requestedRole === "tutor" &&
        userProfile.role === "student" &&
        !userProfile.isActive
      ) {
        await logoutUser();
        setError("Your tutor registration request is still awaiting administrator approval.");
        return;
      }

      if (!userProfile.isActive) {
        await logoutUser();
        setError("This account is awaiting activation by an administrator.");
        return;
      }

      if (userProfile.role !== selectedRole) {
        await logoutUser();
        setError(`This account is registered as ${userProfile.role}, not ${selectedRole}. Please choose the correct portal.`);
        return;
      }

      const roleDestination =
        userProfile.role === "student"
          ? "/dashboard"
          : userProfile.role === "admin"
            ? "/admin"
            : "/tutor";
      const storedDestination = safeInternalRedirect(
        sessionStorage.getItem("redirectAfterLogin"),
        roleDestination,
      );
      const destination = safeInternalRedirect(
        searchParams.get("redirect"),
        storedDestination,
      );
      sessionStorage.removeItem("redirectAfterLogin");
      navigate(destination, { replace: true });
    }

    void finishLogin();
  }, [authLoading, currentUser, navigate, searchParams, selectedRole, userProfile]);

  async function handleForgotPassword() {
    setError("");
    setPasswordResetMessage("");

    const targetEmail = email.trim();
    if (!targetEmail) {
      setError("Enter your email address first, then choose Forgot password.");
      return;
    }

    try {
      setResettingPassword(true);
      await resetPassword(targetEmail);
      setPasswordResetMessage(
        "If an account exists for this email address, Firebase has sent password-reset instructions. Check your inbox and spam folder."
      );
    } catch (caughtError: unknown) {
      console.error("PASSWORD RESET ERROR:", caughtError);
      setError(getFirebaseErrorMessage(caughtError, "Password reset could not be started. Please try again."));
    } finally {
      setResettingPassword(false);
    }
  }

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Email address is required.");
      return;
    }

    if (!password.trim()) {
      setError("Password is required.");
      return;
    }

    try {
      setLoading(true);
      await loginUser(email.trim(), password);
    } catch (caughtError: unknown) {
      console.error("LOGIN ERROR:", caughtError);
      setError(getFirebaseErrorMessage(caughtError, "Login failed. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicLayout>
      <div className="bg-brand-canvas px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <div className="flex justify-center"><Logo /></div>
            <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">Choose your login portal</h1>
            <p className="mt-3 text-slate-600">Select the role assigned to your account before signing in.</p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {portals.map(({ role, title, description, icon: Icon }) => (
              <button
                key={role}
                type="button"
                aria-pressed={selectedRole === role}
                onClick={() => { setSelectedRole(role); setError(""); }}
                className={`rounded-2xl border p-5 text-left transition ${selectedRole === role ? "border-brand-primary bg-brand-soft ring-2 ring-brand-border/50" : "border-slate-200 bg-white hover:border-brand-border hover:shadow-md"}`}
              >
                <Icon className="text-brand-link" size={28} />
                <p className="mt-4 text-lg font-bold text-slate-950">{title} Portal</p>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              </button>
            ))}
          </div>

          <Card className="mx-auto mt-8 w-full max-w-md border-t-4 border-t-brand-gold shadow-lg shadow-slate-900/5">
            <h2 className="text-center text-2xl font-bold text-slate-950">{selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1)} Login</h2>
            {currentUser && !authLoading && profileError && <p role="alert" className="mt-4 text-red-700">
              {profileError} {profileError.startsWith("Registration is incomplete") && selectedRole !== "admin" &&
                <Link className="underline" to={`/register?role=${selectedRole}&resume=1`}>Finish registration</Link>}
            </p>}
            {error && <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">{error}</div>}
            {passwordResetMessage && <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">{passwordResetMessage}</div>}

            <form onSubmit={handleLogin} className="mt-6 space-y-5">
              <label className="block"><span className="mb-2 block font-medium text-slate-700">Email Address</span><Input type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
              <label className="block"><span className="mb-2 block font-medium text-slate-700">Password</span><Input type="password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
              <div className="-mt-2 text-right">
                <button type="button" onClick={() => void handleForgotPassword()} disabled={resettingPassword} className="text-sm font-semibold text-brand-link hover:underline disabled:opacity-50">
                  {resettingPassword ? "Sending reset link..." : "Forgot password?"}
                </button>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>{loading ? "Logging in..." : `Login as ${selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1)}`}</Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              Don&apos;t have an account? <Link to={`/register?role=${selectedRole}${returnPath ? `&redirect=${encodeURIComponent(returnPath)}` : ""}`} className="font-semibold text-brand-link hover:underline">Register or request access</Link>
            </p>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}
