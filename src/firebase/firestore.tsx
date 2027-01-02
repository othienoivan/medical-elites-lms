import { doc, serverTimestamp, runTransaction } from "firebase/firestore";
import { db } from "../config/firebase";

type CreateUserProfileData = {
  uid: string;
  fullName: string;
  email: string;
  role?: "student" | "tutor" | "admin";
  requestedRole?: "student" | "tutor" | "admin";
  isActive?: boolean;
  onboardingSource?: "direct" | "registration-link" | "admin" | "tutor";
  registrationLinkId?: string;
  workspaceMode?: "independent" | "institution";
};

export async function createUserProfile({
  uid,
  fullName,
  email,
  role = "student",
  requestedRole = role,
  isActive = true,
  onboardingSource = "direct",
  registrationLinkId,
  workspaceMode,
}: CreateUserProfileData) {
  const userRef = doc(db, "users", uid);

  if (!["student", "tutor"].includes(role) || requestedRole !== role || !isActive) {
    throw new Error("Invalid public registration role.");
  }
  await runTransaction(db, async tx => {
    if ((await tx.get(userRef)).exists()) {
      throw new Error("This account already has a profile. Sign in with its existing role.");
    }
    tx.set(userRef, {
      uid,
      fullName,
      email,
      role,
      requestedRole,
      profilePhoto: "",
      enrolledCourses: [],
      isActive,
      onboardingSource,
      ...(registrationLinkId ? { registrationLinkId } : {}),
      ...(workspaceMode ? { workspaceMode } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}
