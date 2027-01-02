import { sendEmailVerification } from "firebase/auth";
import useAuth from "../hooks/useAuth";
import { FirebaseError } from "firebase/app";
import { ShieldCheck, Stethoscope, UserCog } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import PublicLayout from "../components/layout/PublicLayout";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Logo from "../components/ui/Logo";
import { loginUser, registerUser } from "../firebase/auth";
import { createUserProfile } from "../firebase/firestore";
import { claimRegistrationLink } from "../firebase/registrationLinks";
import { bootstrapTenantWorkspace } from "../firebase/tenants";
import { safeInternalRedirect } from "../utils/safeRedirect";

type RegistrationRole = "student" | "tutor" | "admin";

const roles: { role: RegistrationRole; title: string; description: string; icon: React.ElementType }[] = [
  { role: "student", title: "Student", description: "Create an active learner account and link it to your institutional student record.", icon: Stethoscope },
  { role: "tutor", title: "Tutor", description: "Create your independent teaching workspace.", icon: ShieldCheck },
  { role: "admin", title: "Administrator", description: "Administrator accounts are invitation-only for institutional security.", icon: UserCog },
];

function isRegistrationRole(value: string | null): value is RegistrationRole {
  return value === "student" || value === "tutor" || value === "admin";
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const {userProfile} = useAuth();
  const [destination,setDestination] = useState<{uid:string;open:()=>void} | null>(null);
  useEffect(()=>{
    if (!destination || userProfile?.uid !== destination.uid) return;
    destination.open();
  },[destination,userProfile]);
  const location = useLocation();
  const query = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const initialRole = isRegistrationRole(query.get("role")) ? query.get("role") as RegistrationRole : "student";
  const joinCode = query.get("join") || "";
  const queryReturnPath = safeInternalRedirect(query.get("redirect"), "");
  const returnPath = safeInternalRedirect(
    queryReturnPath || sessionStorage.getItem("redirectAfterLogin"),
    "",
  );

  const [selectedRole, setSelectedRole] = useState<RegistrationRole>(joinCode ? "student" : initialRole);
  const [resume,setResume] = useState(query.get("resume")==="1");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (queryReturnPath) {
      sessionStorage.setItem("redirectAfterLogin", queryReturnPath);
    }
  }, [queryReturnPath]);

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (selectedRole === "admin") {
      navigate("/contact?subject=admin-access");
      return;
    }
    if (!fullName.trim()) return setError("Full name is required.");
    if (!email.trim()) return setError("Email address is required.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");

    const registeringTutor = selectedRole === "tutor";
    if (registeringTutor && (joinCode || import.meta.env.VITE_ALLOW_PUBLIC_TUTOR_REGISTRATION === "false")) {
      return setError("Direct tutor signup is unavailable here. Contact the administrator.");
    }
    const createdRole = selectedRole;
    let authenticated=false;
    let saved=false;
    try {
      setLoading(true);
      const firebaseUser = resume
        ? (await loginUser(email.trim(),password)).user
        : await registerUser(email.trim(), password);
      authenticated=true;
      const normalizedName = fullName.trim();
      const normalizedEmail = email.trim();

      await createUserProfile({
        uid: firebaseUser.uid,
        fullName: normalizedName,
        email: normalizedEmail,
        role: createdRole,
        requestedRole: selectedRole,
        isActive: true,
        onboardingSource: joinCode ? "registration-link" : "direct",
        registrationLinkId: joinCode || undefined,
        workspaceMode: registeringTutor && !joinCode ? "independent" : undefined,
      });

      saved=true;
      if (!firebaseUser.emailVerified) {
        try { await sendEmailVerification(firebaseUser); }
        catch { alert("Your profile was saved. The verification email could not be sent. Contact support if you need another verification email."); }
      }
      let registrationStatus: "approved" | "pending" | null = null;
      if (joinCode && createdRole === "student") {
        registrationStatus = await claimRegistrationLink(joinCode, {
          uid: firebaseUser.uid,
          fullName: normalizedName,
          email: normalizedEmail,
          role: "student",
          requestedRole: "student",
          enrolledCourses: [],
          isActive: true,
          onboardingSource: "registration-link",
          registrationLinkId: joinCode,
        });
      }

      if (registeringTutor) {
        try {
          await bootstrapTenantWorkspace();
        } catch (workspaceError) {
          console.warn("Tutor workspace bootstrap will retry after login.", workspaceError);
        }
        alert("Tutor registration complete. Please verify your email.");
        setDestination({uid:firebaseUser.uid, open: () => navigate("/tutor?welcome=1", { replace: true })});
      } else if (returnPath && createdRole === "student") {
        alert("Registration successful. Continue to your requested page.");
        sessionStorage.removeItem("redirectAfterLogin");
        setDestination({uid:firebaseUser.uid, open: () => navigate(returnPath, { replace: true })});
      } else if (registrationStatus === "approved") {
        alert("Registration and course-unit enrolment completed successfully. Your assigned learning content is now available.");
        setDestination({uid:firebaseUser.uid, open: () => navigate("/student/course-units", { replace: true })});
      } else if (registrationStatus === "pending") {
        alert("Registration completed. Your course-unit enrolment is awaiting tutor or administrator approval.");
        setDestination({uid:firebaseUser.uid, open: () => navigate("/dashboard", { replace: true })});
      } else {
        alert("Registration successful. Please verify your email before logging in.");
        navigate(`/login?role=${selectedRole}`);
      }
    } catch (caughtError: unknown) {
      console.error(caughtError);
      if (authenticated && !saved) setResume(true);
      if (saved) {
        setError("Your profile is saved. Sign in and reopen your registration link to finish enrolment.");
      } else if (!(caughtError instanceof FirebaseError)) {
        setError(caughtError instanceof Error ? caughtError.message : "Registration failed. Please try again.");
      } else if (caughtError.code === "auth/email-already-in-use") {
        setResume(true);
        setError("This email already has a login. If signup was interrupted, enter the original password and finish registration. Existing roles cannot be changed here.");
      } else if (caughtError.code === "permission-denied") {
        setError("Your login exists but the profile could not be saved. Please retry or contact support.");
      } else if (caughtError.code === "auth/invalid-email") {
        setError("Please enter a valid email address.");
      } else if (caughtError.code === "auth/weak-password") {
        setError("Password is too weak.");
      } else {
        setError(caughtError.message || "Registration failed.");
      }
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
            <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">Register with Medical Elites</h1>
            <p className="mt-3 text-slate-600">Choose the account type you need.</p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {roles.map(({ role, title, description, icon: Icon }) => (
              <button key={role} type="button" disabled={loading || Boolean(joinCode && role!=="student")} aria-pressed={selectedRole === role} onClick={() => { setSelectedRole(role); setError(""); }} className={`rounded-2xl border p-5 text-left transition ${selectedRole === role ? "border-brand-primary bg-brand-soft ring-2 ring-brand-border/50" : "border-slate-200 bg-white hover:border-brand-border hover:shadow-md"}`}>
                <Icon className="text-brand-link" size={28} />
                <p className="mt-4 text-lg font-bold text-slate-950">{title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              </button>
            ))}
          </div>

          {selectedRole === "admin" ? (
            <Card className="mx-auto mt-8 max-w-xl text-center">
              <UserCog className="mx-auto text-brand-link" size={42} />
              <h2 className="mt-4 text-2xl font-bold text-slate-950">Administrator access is invitation-only</h2>
              <p className="mt-3 leading-7 text-slate-600">This protects institutional data and prevents unauthorized privilege creation. Contact Medical Elites or an existing administrator to request access.</p>
              <div className="mt-6"><Link to="/contact?subject=admin-access"><Button>Request Administrator Access</Button></Link></div>
            </Card>
          ) : (
            <Card className="mx-auto mt-8 w-full max-w-md border-t-4 border-t-brand-gold shadow-lg shadow-slate-900/5">
              <h2 className="text-center text-2xl font-bold text-slate-950">{selectedRole === "student" ? "Student Registration" : "Tutor Registration"}</h2>
              {error && <div className="mt-5 rounded-lg bg-red-50 p-3 text-red-700">{error}</div>}
              {resume && <p className="mt-4 text-sm">Use your original email and password to complete an unfinished signup. <button type="button" className="underline" onClick={()=>{setResume(false);setError("")}}>Start a new account</button></p>}
              <form onSubmit={handleRegister} className="mt-6 space-y-5">
                <label className="block"><span className="mb-2 block font-medium">Full Name</span><Input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></label>
                <label className="block"><span className="mb-2 block font-medium">Email Address</span><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
                <label className="block"><span className="mb-2 block font-medium">Password</span><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
                <label className="block"><span className="mb-2 block font-medium">Confirm Password</span><Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></label>
                <Button type="submit" className="w-full" disabled={loading}>{loading ? "Submitting..." : resume ? "Finish registration" : selectedRole === "student" ? "Create Student Account" : "Create Tutor Account"}</Button>
              </form>
              <p className="mt-6 text-center text-sm text-slate-600">Already have an account? <Link to={`/login?role=${selectedRole}${returnPath ? `&redirect=${encodeURIComponent(returnPath)}` : ""}`} className="font-semibold text-brand-link hover:underline">Login</Link></p>
            </Card>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
