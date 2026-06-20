import {
  applicationDefault,
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const firebaseAdminApp =
  getApps().length === 0
    ? initializeApp({
        credential: applicationDefault(),
        projectId: process.env.GOOGLE_CLOUD_PROJECT,
      })
    : getApp();

export const adminAuth = getAuth(firebaseAdminApp);
export const firestore = getFirestore(firebaseAdminApp);
