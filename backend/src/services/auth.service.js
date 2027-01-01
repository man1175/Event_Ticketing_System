import { getSigningKey } from "../config/signing-key.js";
import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import { findUserByEmail, saveUser } from "../repositories/user-store.js";
import { hashPassword, verifyPassword } from "./password.js";

export async function registerUser(name, email, password) {
  const existingUser = await findUserByEmail(email.trim());
  if (existingUser) {
    return null;
  }

  const user = {
    id: randomUUID(),
    role: "user",
    name: name.trim(),
    email: email.trim(),
    passwordHash: await hashPassword(password),
    createdAt: new Date()
  };

  try {
    await saveUser(user);
  } catch (error) {
    // Another request may have registered this email after our lookup.
    if (error.code === 11000 && error.keyPattern?.email === 1) {
      return null;
    }
    throw error;
  }

  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function authenticate(email, password) {
  const user = await findUserByEmail(email.trim());
  // Do Argon2 work even for an unknown email to avoid a fast failure path.
  if (!user) {
    await hashPassword(password);
  }

  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    return { status: 401, error: "Invalid email or password" };
  }

  // JWT_SECRET is a 32-byte random key encoded as 64 hexadecimal characters.
  const key = getSigningKey();
  if (!key) {
    return { status: 500, error: "Login unavailable" };
  }

  const { role = "user" } = user;
  if (role !== "user" && role !== "admin") {
    return { status: 403, error: "Access denied" };
  }

  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(key);

  return { id: user.id, name: user.name, email: user.email, role, token };
}
