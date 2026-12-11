export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameError(username: string): string | null {
  if (!/^[a-z0-9_]{3,32}$/.test(username)) {
    return "Use 3 to 32 characters: letters, numbers or _.";
  }
  return null;
}

export function passwordError(password: string, confirm: string): string | null {
  if (password.length < PASSWORD_MIN) {
    return `Use a password with at least ${PASSWORD_MIN} characters.`;
  }
  if (password.length > PASSWORD_MAX) {
    return `Use a password with at most ${PASSWORD_MAX} characters.`;
  }
  if (password !== confirm) return "The two passwords are not the same.";
  return null;
}
