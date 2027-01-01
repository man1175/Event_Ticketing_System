export function getSigningKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) return null;
  return Buffer.from(secret, "hex");
}
