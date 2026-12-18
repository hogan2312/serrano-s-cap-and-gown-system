import { Children, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ReactNode, SelectHTMLAttributes } from "react";

type Props = SelectHTMLAttributes<HTMLSelectElement>;
type Option = { value: string; label: string; disabled: boolean };

function textFromNode(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textFromNode(node.props.children);
  return "";
}

/** Styled, touch-friendly select. Uses an in-app popover instead of the OS picker. */
export function Select({ className = "", children, value, defaultValue, onChange, disabled, ...props }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? ""));
  const selectedValue = value !== undefined ? String(value) : internalValue;
  const options = useMemo<Option[]>(() => Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>(child) || child.type !== "option") return [];
    const optionValue = String(child.props.value ?? "");
    const label = textFromNode(child.props.children).trim() || optionValue;
    return [{ value: optionValue, label, disabled: Boolean(child.props.disabled) }];
  }), [children]);
  const selected = options.find((option) => option.value === selectedValue);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
  }, [open]);

  const choose = (next: string) => {
    if (value === undefined) setInternalValue(next);
    const target = { ...props, value: next } as unknown as HTMLSelectElement;
    onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  return <div ref={rootRef} className={`scag-select ${className}`.trim()}>
    <button type="button" id={props.id} aria-label={props["aria-label"]} title={props.title} className="scag-select__trigger" aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen((current) => !current)}>
      <span className={selected ? "" : "scag-select__placeholder"}>{selected?.label ?? options[0]?.label ?? "Select an option"}</span>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div className="scag-select__menu" role="listbox">{options.map((option) => <button key={`${option.value}-${option.label}`} type="button" role="option" aria-selected={option.value === selectedValue} disabled={option.disabled} className={option.value === selectedValue ? "is-selected" : ""} onClick={() => choose(option.value)}>{option.label}{option.value === selectedValue && <span aria-hidden="true">✓</span>}</button>)}</div>}
    <select className="scag-select__native" tabIndex={-1} aria-hidden="true" value={selectedValue} disabled={disabled} onChange={onChange} {...props}>{children}</select>
  </div>;
}
