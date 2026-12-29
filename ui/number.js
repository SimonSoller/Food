// German numbers: a comma for decimals, a point for thousands.

const THOUSANDS = /^\d{1,3}(\.\d{3})+(,\d*)?$/;

/** What a field holds, with a comma or a point; NaN if it is no number. */
export function parseNumber(text) {
  const plain = String(text ?? '').replace(/\s/g, '');
  const dotted = (THOUSANDS.test(plain) ? plain.replace(/\./g, '') : plain).replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(dotted) ? Number(dotted) : NaN;
}

/** As text for reading: whole and with thousands points. */
export const whole = (n) => Math.round(n).toLocaleString('de-DE');

/** As text for a field: at most one decimal, no thousands points; '' for unknown. */
export const plain = (n) => (Number.isFinite(n) ? String(Math.round(n * 10) / 10).replace('.', ',') : '');
