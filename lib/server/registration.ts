import "server-only";

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

export type RegistrationInput = {
  full_name: string;
  student_id: string;
  gender: string;
  program: string;
  year_level: string;
  section: string;
  phone: string;
  email: string;
};

const YEAR_LEVELS = new Set(["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"]);
const GENDERS = new Set(["Male", "Female", "Prefer not to say"]);

function clean(value: unknown, max: number) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

export function parseRegistrationInput(form: FormData) {
  const input: RegistrationInput = {
    full_name: clean(form.get("full_name"), 100),
    student_id: clean(form.get("student_id"), 40),
    gender: clean(form.get("gender"), 30),
    program: clean(form.get("program"), 120),
    year_level: clean(form.get("year_level"), 20),
    section: clean(form.get("section"), 30),
    phone: clean(form.get("phone"), 30),
    email: clean(form.get("email"), 120).toLowerCase(),
  };

  const honeypot = clean(form.get("website"), 200);
  const turnstileToken = clean(form.get("turnstile_token"), 4096);

  const errors: string[] = [];
  if (honeypot) errors.push("Invalid submission.");
  if (!input.full_name || input.full_name.length < 2) errors.push("Full name is required.");
  if (!input.student_id || input.student_id.length < 3) errors.push("Student ID number is required.");
  if (!GENDERS.has(input.gender)) errors.push("Please select a valid gender.");
  if (!input.program) errors.push("Program/course is required.");
  if (!YEAR_LEVELS.has(input.year_level)) errors.push("Please select a valid year level.");
  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) errors.push("A valid email address is required.");
  if (input.phone && !/^[0-9+()\-\s]{7,30}$/.test(input.phone)) errors.push("Please enter a valid mobile number.");
  if (!/^[A-Za-z0-9\- ]{3,40}$/.test(input.student_id)) errors.push("Student ID number contains invalid characters.");

  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    errors.push("Please upload your photo.");
  } else {
    if (!ALLOWED_PHOTO_TYPES.has(photo.type)) errors.push("Photo must be a JPG, PNG, WEBP, or GIF image.");
    if (photo.size > MAX_PHOTO_BYTES) errors.push("Photo must be 2MB or smaller.");
  }

  return {
    ok: errors.length === 0,
    errors,
    input,
    honeypot,
    turnstileToken,
    photo: photo instanceof File ? photo : null,
  };
}
