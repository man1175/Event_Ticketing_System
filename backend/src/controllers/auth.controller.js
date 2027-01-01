import { getSigningKey } from "../middleware/auth.js";
import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import { isValidEmail, isValidPassword } from "../validators/user-validation.js";
import { findUserByEmail, saveUser } from "../repositories/user-store.js";
import { hashPassword, verifyPassword } from "../services/password.js";

export async function register(req, res) {
  const email = req.body?.email;

  if (!isValidEmail(email)) {
    return res.status(400).json({
      message: "Invalid email address"
    });
  }

  const password = req.body?.password;

  if (typeof password !== "string" || !isValidPassword(password)) {
    return res.status(400).json({
      message: "Invalid password"
    });
  }

  const name = req.body?.name;

  if (typeof name !== "string" || name.trim() === "") {
    return res.status(400).json({
      message: "Invalid name"
    });
  }

  const existingUser = await findUserByEmail(email.trim());
  if (existingUser) {
    return res.status(409).json({ message: "Email already registered" });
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
      return res.status(409).json({ message: "Email already registered" });
    }
    throw error;
  }

  return res.status(201).json({
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email
  });
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || typeof password !== "string" || !password.trim()) {
    return res.status(400).json({ message: "Email and password required" });
  }

  const user = await findUserByEmail(email.trim());
  // Do Argon2 work even for an unknown email to avoid a fast failure path.
  if (!user) {
    await hashPassword(password);
  }

  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  // JWT_SECRET is a 32-byte random key encoded as 64 hexadecimal characters.
  const key = getSigningKey();
  if (!key) {
    return res.status(500).json({ message: "Login unavailable" });
  }

  const { role = "user" } = user;
  if (role !== "user" && role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(key);

  res.set("Cache-Control", "no-store");
  return res.status(200).json({ id: user.id, name: user.name, email: user.email, role, token });
}
