import app from "./app.js";
import { connectDatabase } from "./config/database.js";
import { getSigningKey } from "./config/signing-key.js";

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("Invalid PORT");
}
if (!getSigningKey()) {
  throw new Error("JWT_SECRET must contain 64 hexadecimal characters");
}

await connectDatabase();

export const server = app.listen(port, "127.0.0.1", () => {
  console.log("API listening at http://127.0.0.1:" + server.address().port);
});
