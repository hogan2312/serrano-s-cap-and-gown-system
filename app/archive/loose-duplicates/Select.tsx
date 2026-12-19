import { Children, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ReactNode, SelectHTMLAttributes } from "react";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  searchable?: boolean;
  searchPlaceholder?: string;
};
type Option = { value: string; label: string; disabled: boolean };

function textFromNode(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textFromNode(node.props.children);
  return "";
}

export function Select({
  className = "",
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  searchable = true,
  searchPlaceholder = "Search options...",
  ...props
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? ""));
  const selectedValue = value !== undefined ? String(value) : internalValue;

  const options = useMemo<Option[]>(
    () =>
      Children.toArray(children).flatMap((child) => {
        if (!isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>(child) || child.type !== "option") {
          return [];
        }
        const optionValue = String(child.props.value ?? "");
        const label = textFromNode(child.props.children).trim() || optionValue;
        return [{ value: optionValue, label, disabled: Boolean(child.props.disabled) }];
      }),
    [children],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }, [options, query]);

  const selected = options.find((o) => o.value === selectedValue);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    requestAnimationFrame(() => searchRef.current?.focus());
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (next: string) => {
    if (value === undefined) setInternalValue(next);
    const target = { ...props, value: next } as unknown as HTMLSelectElement;
    onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={`scag-select ${className}`.trim()}>
      <button
        type="button"
        className="scag-select__trigger ui-input"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{selected?.label ?? "Select an option"}</span>
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>

      {open ? (
        <div
          className="scag-select__popover"
          role="listbox"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              const item = filtered[activeIndex];
              if (item && !item.disabled) {
                e.preventDefault();
                choose(item.value);
              }
            }
          }}
        >
          {searchable ? (
            <div className="scag-select__search-wrap">
              <input
                ref={searchRef}
                type="search"
                className="scag-select__search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
              {query ? (
                <button
                  type="button"
                  className="scag-select__clear"
                  onClick={() => {
                    setQuery("");
                    setActiveIndex(0);
                  }}
                  aria-label="Clear search"
                >
                  ×
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="scag-select__list">
            {filtered.length === 0 ? (
              <div className="scag-select__empty">No matching options</div>
            ) : (
              filtered.map((opt, idx) => (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={opt.value === selectedValue}
                  disabled={opt.disabled}
                  className={`scag-select__option${opt.value === selectedValue ? " scag-select__option--selected" : ""}${idx === activeIndex ? " scag-select__option--active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => choose(opt.value)}
                >
                  {opt.label}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
