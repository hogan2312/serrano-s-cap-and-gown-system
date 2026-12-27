import { useLayoutEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from "react";
import { Input } from "./Input";
import { contactDigits, formatContactNumber } from "../../lib/contactNumber";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "maxLength"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** Accepts digits only and inserts the dashes of 0912-345-6789 while typing. */
export function ContactNumberInput({ value, onValueChange, ...props }: Props) {
  const ref = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  const [, setTick] = useState(0);

  // Keep the cursor beside the digit being edited after the dashes are re-added.
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input || caret.current === null) return;
    let position = 0;
    for (let seen = 0; position < input.value.length && seen < caret.current; position += 1) {
      if (/\d/.test(input.value[position])) seen += 1;
    }
    input.setSelectionRange(position, position);
    caret.current = null;
  });

  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    ref.current = input;
    let digits = input.value.replace(/\D/g, "");
    let before = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
    const inputType = (event.nativeEvent as InputEvent).inputType;
    // Deleting a dash should delete the digit beside it, not just put the dash back.
    if (digits === value.replace(/\D/g, "") && input.value.length < value.length) {
      if (inputType === "deleteContentBackward" && before > 0) {
        digits = digits.slice(0, before - 1) + digits.slice(before);
        before -= 1;
      } else if (inputType === "deleteContentForward") {
        digits = digits.slice(0, before) + digits.slice(before + 1);
      }
    }
    // A full number does not accept extra digits typed into the middle of it.
    if (value.replace(/\D/g, "").length === 11 && digits.length === 12 && inputType === "insertText" && !digits.startsWith("63")) {
      caret.current = before - 1;
      setTick((tick) => tick + 1);
      return;
    }
    const removedPrefix = digits.length - contactDigits(digits).length;
    caret.current = digits.startsWith("63") && removedPrefix > 0 ? Math.max(0, before - 1) : before;
    onValueChange(formatContactNumber(digits));
    setTick((tick) => tick + 1);
  }

  return (
    <Input
      {...props}
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      placeholder="0912-345-6789"
      pattern="\d{4}-\d{3}-\d{4}"
      title="11 digits, like 0912-345-6789"
      value={value}
      onChange={change}
    />
  );
}
