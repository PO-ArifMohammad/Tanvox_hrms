/** Minimal RFC-4180 CSV writer (quotes fields containing separators, quotes or newlines). */
export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    // Neutralise spreadsheet formula injection (=, +, -, @, tab or line break at the start of a text cell)
    // An international phone number ("+91 98765 43210") is only digits and spaces, so it is left as it is.
    const safe = typeof v === 'string' && /^[=+\-@\t\r\n]/.test(s) && !/^\+\d[\d ]{6,18}$/.test(s) ? `'${s}` : s;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
}
