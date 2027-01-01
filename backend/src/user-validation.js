export function isValidEmail(email) {

    return email.trim() !== "" && email.includes("@");
}
