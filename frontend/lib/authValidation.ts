/** Client-side field checks for the login and sign-up forms. */

export interface LoginForm {
  email: string;
  password: string;
}

export interface SignupForm {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

function emailError(email: string): string | undefined {
  if (!email.trim()) return "Enter your email.";
  if (!EMAIL_PATTERN.test(email.trim())) return "Enter a valid email address.";
  return undefined;
}

export function validateLogin(form: LoginForm): FieldErrors<LoginForm> {
  const errors: FieldErrors<LoginForm> = {};
  const email = emailError(form.email);
  if (email) errors.email = email;
  if (!form.password) errors.password = "Enter your password.";
  return errors;
}

export function validateSignup(form: SignupForm): FieldErrors<SignupForm> {
  const errors: FieldErrors<SignupForm> = {};
  const username = form.username.trim();

  if (!username) errors.username = "Choose a username.";
  else if (username.length < 3 || username.length > 50)
    errors.username = "Username must be 3–50 characters.";
  else if (!/^[A-Za-z0-9_]+$/.test(username))
    errors.username = "Use only letters, numbers, and underscores.";

  const email = emailError(form.email);
  if (email) errors.email = email;

  if (form.password.length < 8) errors.password = "Password must be at least 8 characters.";
  if (form.confirmPassword !== form.password) errors.confirmPassword = "Passwords do not match.";

  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}

/** The email check on its own (forgot-password form). */
export function validateEmail(email: string): string | undefined {
  return emailError(email);
}

export interface AccountForm {
  username: string;
  email: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** Account settings. The password fields only count when a new password is typed. */
export function validateAccount(form: AccountForm, currentEmail?: string): FieldErrors<AccountForm> {
  const errors: FieldErrors<AccountForm> = {};
  const username = form.username.trim();
  const emailChanges =
    currentEmail !== undefined && form.email.trim().toLowerCase() !== currentEmail.toLowerCase();

  if (username.length < 3 || username.length > 50)
    errors.username = "Username must be 3–50 characters.";
  else if (!/^[A-Za-z0-9_]+$/.test(username))
    errors.username = "Use only letters, numbers, and underscores.";

  const email = emailError(form.email);
  if (email) errors.email = email;

  const passwordChanges = !!(form.newPassword || form.confirmPassword);
  if ((passwordChanges || emailChanges) && !form.currentPassword)
    errors.currentPassword = "Enter your current password.";
  if (passwordChanges)
    Object.assign(errors, validateNewPassword(form.newPassword, form.confirmPassword));
  return errors;
}

/** New password + confirmation (account settings and the reset page). */
export function validateNewPassword(
  newPassword: string,
  confirmPassword: string,
): { newPassword?: string; confirmPassword?: string } {
  const errors: { newPassword?: string; confirmPassword?: string } = {};
  if (newPassword.length < 8) errors.newPassword = "Password must be at least 8 characters.";
  if (confirmPassword !== newPassword) errors.confirmPassword = "Passwords do not match.";
  return errors;
}
