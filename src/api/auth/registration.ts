export function isDuplicateEmailError(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const { code, email, error, detail, message } = data as Record<string, unknown>;
  if (code === "email_exists") return true;

  // Older verification responses and field-level validation return text.
  return [email, error, detail, message].flat().some(
    (value) =>
      typeof value === "string" &&
      /\be-?mail\b.*\balready (?:exists|registered|in use|taken)\b/i.test(value),
  );
}
