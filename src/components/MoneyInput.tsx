"use client";

import type { InputHTMLAttributes } from "react";

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * Peso amounts typed or pasted as "1750000", "1.750.000", "$ 1,750,000" or "01750000".
 * Any whole number is valid (no step), and the value is shown with thousands separators.
 * `nullable` returns null when the field is emptied (optional amounts such as the appraisal).
 */
export default function MoneyInput({ value, onValueChange, nullable = false, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  nullable?: boolean;
}) {
  return <input
    {...rest}
    type="text"
    inputMode="numeric"
    autoComplete="off"
    value={value === null ? "" : groupThousands(String(Math.max(0, Math.round(value))))}
    onChange={event => {
      // Drop decimals written after a comma (",00") and every non-digit (spaces, $, dots).
      const digits = event.target.value.replace(/,\d{0,2}$/, "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
      if (!digits) { onValueChange(nullable ? null : 0); return; }
      onValueChange(Math.min(Number(digits), Number.MAX_SAFE_INTEGER));
    }}
  />;
}
