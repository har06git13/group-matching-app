import type {
  NextFunction,
  Request,
  Response,
} from "express";

import { adminAuth } from "../lib/firebaseAdmin.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authorization = req.header("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authorization header is required",
    });
    return;
  }

  const idToken = authorization.slice("Bearer ".length);

  try {
    req.user = await adminAuth.verifyIdToken(idToken);
    next();
  } catch (error) {
    console.error("Firebase ID token verification failed:", error);

    res.status(401).json({
      error: "Invalid or expired ID token",
    });
  }
}
