import { getSigningKey } from "../config/signing-key.js";
import { findAccountRole } from "../repositories/user-store.js";
import { errors, jwtVerify } from "jose";

function unauthorized(res) {
  return res.set("WWW-Authenticate", "Bearer")
    .status(401).json({ message: "Authentication required" });
}

export async function requireAuth(req, res, next) {
  const match = /^Bearer +([^\s]+)$/i.exec(req.get("Authorization") ?? "");
  if (!match) return unauthorized(res);

  const key = getSigningKey();
  if (!key) return res.status(500).json({ message: "Authentication unavailable" });

  try {
    const { payload } = await jwtVerify(match[1], key, {
      algorithms: ["HS256"],
      typ: "JWT",
      requiredClaims: ["sub", "iat", "exp"],
      maxTokenAge: "15m"
    });
    if (typeof payload.sub !== "string" || !payload.sub.trim()) return unauthorized(res);
    req.userId = payload.sub;
  } catch (error) {
    if (error instanceof errors.JOSEError) return unauthorized(res);
    return next(error);
  }

  return next();
}
export function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    // Use current permissions even when the JWT predates a role change.
    const account = await findAccountRole(req.userId);
    if (!account) return unauthorized(res);

    // Accounts created before roles were introduced have ordinary user access.
    const { role = "user" } = account;
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ message: "Access denied" });
    }
    return next();
  };
}
