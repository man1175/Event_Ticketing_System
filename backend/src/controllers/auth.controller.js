import { registerUser, authenticate } from "../services/auth.service.js";
import { isValidEmail, isValidPassword } from "../validators/user-validation.js";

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

  const user = await registerUser(name, email, password);
  if (!user) return res.status(409).json({ message: "Email already registered" });
  return res.status(201).json(user);
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || typeof password !== "string" || !password.trim()) {
    return res.status(400).json({ message: "Email and password required" });
  }

  const result = await authenticate(email, password);
  if (result.error) return res.status(result.status).json({ message: result.error });
  return res.set("Cache-Control", "no-store").json(result);
}
