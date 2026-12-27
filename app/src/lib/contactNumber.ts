/** Contact numbers are 11 digits, written 0912-345-6789. */
export const CONTACT_NUMBER_PATTERN = /^\d{4}-\d{3}-\d{4}$/;
export const CONTACT_NUMBER_MESSAGE = "Contact number must be 11 digits, like 0912-345-6789.";

/** Digits only, with a +63 country code turned back into a leading 0. */
export function contactDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("63") && digits.length >= 12) digits = `0${digits.slice(2)}`;
  return digits.slice(0, 11);
}

export function formatContactNumber(value: string) {
  const digits = contactDigits(value);
  if (digits.length > 7) return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  if (digits.length > 4) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return digits;
}

/** Tidies a saved value for editing, but leaves anything that would lose digits untouched. */
export function formatStoredContactNumber(value: string | null | undefined) {
  const raw = (value ?? "").trim();
  const count = raw.replace(/\D/g, "").length;
  const fits = count <= 11 || (count === 12 && raw.replace(/\D/g, "").startsWith("63"));
  return fits && /^[\d\s()+.-]*$/.test(raw) ? formatContactNumber(raw) : raw;
}

export const isContactNumber = (value: string) => CONTACT_NUMBER_PATTERN.test(value.trim());
