export function isValidEmail(email) {
  if (typeof email !== "string") return false;

  const parts = email.trim().split("@");
  if (parts.length !== 2) return false;

  const [username, domain] = parts;
  if (!username || /\s/.test(username + domain)) return false;

  const labels = domain.split(".");
  return labels.length >= 2 && labels.every(label => label.length > 0);
}


export function isValidPassword(password) {
      
   return password.length >= 8 && password.trim() !== "";
}
