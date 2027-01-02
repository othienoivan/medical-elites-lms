import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, onSnapshot, type DocumentData } from "firebase/firestore";

import { auth, db } from "../config/firebase";
import type { AppUser, UserRole } from "../models/User";
import { synchronizeStudentIdentity } from "../firebase/identitySync";
import { AuthContext, type AuthContextValue } from "./auth-context";

type AuthProviderProps = {
  children: ReactNode;
};

function isUserRole(value: unknown): value is UserRole {
  return value === "student" || value === "tutor" || value === "admin";
}

function readProfile(user: FirebaseUser, data: DocumentData): AppUser {
  if ((data.uid != null && data.uid !== user.uid) || !isUserRole(data.role)) throw new Error("Invalid account profile");
  return {
    uid: user.uid,
    fullName:
      typeof data.fullName === "string" && data.fullName.trim()
        ? data.fullName
        : user.displayName || user.email || "User",
    email:
      typeof data.email === "string" ? data.email : user.email || "",
    role: data.role,
    platformRole: data.platformRole === "super_admin" || data.platformRole === "platform_support" || data.platformRole === "platform_finance" ? data.platformRole : undefined,
    requestedRole: isUserRole(data.requestedRole) ? data.requestedRole : undefined,
    tenantId: typeof data.tenantId === "string" ? data.tenantId : undefined,
    tenantIds: Array.isArray(data.tenantIds) ? data.tenantIds.filter((id): id is string => typeof id === "string") : [],
    activeTenantId: typeof data.activeTenantId === "string" ? data.activeTenantId : undefined,
    institutionId: typeof data.institutionId === "string" ? data.institutionId : undefined,
    institutionName: typeof data.institutionName === "string" ? data.institutionName : undefined,
    linkedTutorIds: Array.isArray(data.linkedTutorIds) ? data.linkedTutorIds.filter((id): id is string => typeof id === "string") : [],
    programmeIds: Array.isArray(data.programmeIds) ? data.programmeIds.filter((id): id is string => typeof id === "string") : [],
    assignedCourseUnitIds: Array.isArray(data.assignedCourseUnitIds) ? data.assignedCourseUnitIds.filter((id): id is string => typeof id === "string") : [],
    academicYear: typeof data.academicYear === "string" ? data.academicYear : undefined,
    yearOfStudy: typeof data.yearOfStudy === "string" ? data.yearOfStudy : undefined,
    semester: typeof data.semester === "string" ? data.semester : undefined,
    studentGroupId: typeof data.studentGroupId === "string" ? data.studentGroupId : undefined,
    onboardingSource: data.onboardingSource as AppUser["onboardingSource"],
    registrationLinkId: typeof data.registrationLinkId === "string" ? data.registrationLinkId : undefined,
    profilePhoto:
      typeof data.profilePhoto === "string" ? data.profilePhoto : "",
    profilePhotoPath:
      typeof data.profilePhotoPath === "string" ? data.profilePhotoPath : undefined,
    enrolledCourses: Array.isArray(data.enrolledCourses)
      ? data.enrolledCourses.filter(
          (courseId): courseId is string => typeof courseId === "string"
        )
      : [],
    isActive: data.isActive !== false,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(
    auth.currentUser
  );
  const [userProfile, setUserProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    let generation = 0;
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      const session = ++generation;
      unsubscribeProfile?.();
      unsubscribeProfile = null;
      setCurrentUser(user);
      setUserProfile(null);
      setProfileError(null);
      setLoading(Boolean(user));
      if (!user) return;

      let synchronized = false;
      const fail = () => {
        if (session !== generation) return;
        setUserProfile(null);
        setProfileError("Your account profile could not be loaded. Please try again.");
        setLoading(false);
      };
      // Firebase signs in before registration writes the profile. Keep listening
      // for the committed document without inventing a role or syncing a student.
      unsubscribeProfile = onSnapshot(doc(db, "users", user.uid), {includeMetadataChanges:true}, snapshot => {
        if (session !== generation || snapshot.metadata.hasPendingWrites) return;
        if (!snapshot.exists()) {
          if (snapshot.metadata.fromCache) return;
          setUserProfile(null);
          setProfileError("Registration is incomplete. Finish setting up your account.");
          setLoading(false);
          return;
        }
        try {
          const profile = readProfile(user, snapshot.data());
          setUserProfile(profile);
          setProfileError(null);
          setLoading(false);
          if (!synchronized && !snapshot.metadata.fromCache && profile.role === "student" && profile.isActive) {
            synchronized = true;
            void synchronizeStudentIdentity(user.uid, user.email).catch(error =>
              console.error("Failed to synchronize student identity:", error));
          }
        } catch { fail(); }
      }, fail);
    });
    return () => {
      generation++;
      unsubscribeProfile?.();
      unsubscribeAuth();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      currentUser,
      userProfile,
      role: userProfile?.role ?? null,
      loading,
      profileError,
    }),
    [currentUser, userProfile, loading, profileError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
