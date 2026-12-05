import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export interface NormalizedPhone {
  e164: string;
  countryCode: string;
  nationalNumber: string;
  country: CountryCode | undefined;
}

export const COMMON_COUNTRY_CODES = [
  { code: '+1', label: 'US / CA (+1)', country: 'US' },
  { code: '+44', label: 'UK (+44)', country: 'GB' },
  { code: '+91', label: 'India (+91)', country: 'IN' },
  { code: '+61', label: 'Australia (+61)', country: 'AU' },
  { code: '+49', label: 'Germany (+49)', country: 'DE' },
  { code: '+33', label: 'France (+33)', country: 'FR' },
  { code: '+81', label: 'Japan (+81)', country: 'JP' },
  { code: '+65', label: 'Singapore (+65)', country: 'SG' },
  { code: '+55', label: 'Brazil (+55)', country: 'BR' },
  { code: '+234', label: 'Nigeria (+234)', country: 'NG' },
] as const;

export function normalizeCountryCode(rawCountryCode: string): string | null {
  const digits = rawCountryCode.replace(/\D/g, '');
  if (digits.length < 1 || digits.length > 4) {
    return null;
  }
  return `+${digits}`;
}

export function normalizePhoneNumber(
  rawCountryCode: string,
  rawPhoneNumber: string,
): NormalizedPhone | null {
  const trimmedNumber = rawPhoneNumber.trim();
  const normalizedCode = normalizeCountryCode(rawCountryCode);

  if (!normalizedCode) {
    return null;
  }

  let candidate: string;
  if (trimmedNumber.startsWith('+')) {
    const plusDigits = trimmedNumber.replace(/[^\d+]/g, '');
    candidate = plusDigits;
  } else {
    const nationalDigits = trimmedNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!nationalDigits) {
      return null;
    }
    candidate = `${normalizedCode}${nationalDigits}`;
  }

  const parsed = parsePhoneNumberFromString(candidate);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  return {
    e164: parsed.number,
    countryCode: `+${parsed.countryCallingCode}`,
    nationalNumber: parsed.nationalNumber,
    country: parsed.country,
  };
}
