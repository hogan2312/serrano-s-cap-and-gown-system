import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ChangeEvent, CSSProperties, ReactNode, SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  /** Defaults to the shared SCAG rule: searchable when 6+ options are available. */
  searchable?: boolean;
  searchPlaceholder?: string;
  placeholder?: string;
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
  searchable,
  searchPlaceholder = "Search options...",
  placeholder = "Select an option",
  id,
  name,
  required,
  form,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  ...props
}: Props) {
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? ""));
  const selectedValue = value !== undefined ? String(value) : internalValue;

  const options = useMemo<Option[]>(() => Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>(child) || child.type !== "option") return [];
    const optionValue = String(child.props.value ?? "");
    const label = textFromNode(child.props.children).trim() || optionValue;
    return [{ value: optionValue, label, disabled: Boolean(child.props.disabled) }];
  }), [children]);

  const availableOptionCount = options.filter((option) => !option.disabled && option.value !== "").length;
  const showSearch = searchable ?? availableOptionCount >= 6;
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? options.filter((option) => option.label.toLocaleLowerCase().includes(q) || option.value.toLocaleLowerCase().includes(q)) : options;
  }, [options, query]);
  const selected = options.find((option) => option.value === selectedValue);
  const enabledIndexes = filtered.flatMap((option, index) => option.disabled ? [] : [index]);
  const activeOption = filtered[activeIndex];

  // The list is drawn outside the modal so footers and scroll areas can never cover or clip it.
  useLayoutEffect(() => {
    if (!open) { setPosition(null); return; }
    const place = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const box = trigger.getBoundingClientRect();
      const view = window.visualViewport;
      const viewTop = view?.offsetTop ?? 0;
      const viewBottom = viewTop + (view?.height ?? window.innerHeight);
      const screenWidth = document.documentElement.clientWidth;
      const below = viewBottom - box.bottom - 14;
      const above = box.top - viewTop - 14;
      const up = below < 240 && above > below;
      const width = Math.min(Math.max(box.width, 240), screenWidth - 16);
      setPosition({
        position: "fixed",
        left: Math.max(8, Math.min(box.left, screenWidth - width - 8)),
        right: "auto",
        width,
        minWidth: 0,
        top: up ? "auto" : box.bottom + 6,
        bottom: up ? window.innerHeight - box.top + 6 : "auto",
        maxHeight: Math.max(120, Math.min(340, up ? above : below)),
        zIndex: 2147483500,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open]);

  const ready = position !== null;

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (!ready) return;
    if (showSearch) requestAnimationFrame(() => searchRef.current?.focus());
    else requestAnimationFrame(() => popoverRef.current?.querySelector<HTMLButtonElement>("[role='option']:not(:disabled)")?.focus());
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, showSearch, ready]);

  useEffect(() => {
    if (!open || !activeOption) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, activeOption]);

  useEffect(() => {
    if (activeIndex >= filtered.length || filtered[activeIndex]?.disabled) {
      setActiveIndex(enabledIndexes[0] ?? 0);
    }
  }, [activeIndex, enabledIndexes, filtered]);

  const close = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const choose = (next: string) => {
    if (value === undefined) setInternalValue(next);
    const target = { ...props, name, id, value: next } as unknown as HTMLSelectElement;
    onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    close();
  };

  const moveActive = (direction: 1 | -1) => {
    if (!enabledIndexes.length) return;
    const currentPosition = enabledIndexes.indexOf(activeIndex);
    const nextPosition = currentPosition < 0
      ? (direction > 0 ? 0 : enabledIndexes.length - 1)
      : Math.max(0, Math.min(enabledIndexes.length - 1, currentPosition + direction));
    const nextIndex = enabledIndexes[nextPosition];
    setActiveIndex(nextIndex);
    if (!showSearch) requestAnimationFrame(() => optionRefs.current[nextIndex]?.focus());
  };

  return (
    <div ref={rootRef} className={`scag-select ${className}`.trim()}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="scag-select__trigger ui-input"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-required={required || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen((previous) => !previous)}
        onKeyDown={(event) => {
          // With nothing to focus in the list, Escape still closes only the list, not the modal.
          if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return;
          }
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!open) {
              setActiveIndex(Math.max(0, options.findIndex((option) => option.value === selectedValue && !option.disabled)));
              setOpen(true);
            }
          }
          if (event.key === "ArrowUp" && !open) {
            event.preventDefault();
            setActiveIndex(Math.max(0, options.findIndex((option) => option.value === selectedValue && !option.disabled)));
            setOpen(true);
          }
        }}
      >
        <span>{selected?.label ?? placeholder}</span>
        <span aria-hidden="true" className="scag-select__chevron">{open ? "▴" : "▾"}</span>
      </button>
      {name ? <input type="hidden" name={name} form={form} value={selectedValue} /> : null}

      {open && position ? createPortal(
        <div
          ref={popoverRef}
          className="scag-select__popover"
          style={position}
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              // Hand focus back to the field so Tab carries on inside the form.
              triggerRef.current?.focus();
              setOpen(false);
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === "ArrowDown") {
              event.preventDefault();
              moveActive(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              moveActive(-1);
            } else if (event.key === "Home" && !(event.target instanceof HTMLInputElement)) {
              event.preventDefault();
              if (enabledIndexes.length) {
                setActiveIndex(enabledIndexes[0]);
                if (!showSearch) requestAnimationFrame(() => optionRefs.current[enabledIndexes[0]]?.focus());
              }
            } else if (event.key === "End" && !(event.target instanceof HTMLInputElement)) {
              event.preventDefault();
              if (enabledIndexes.length) {
                const lastIndex = enabledIndexes[enabledIndexes.length - 1];
                setActiveIndex(lastIndex);
                if (!showSearch) requestAnimationFrame(() => optionRefs.current[lastIndex]?.focus());
              }
            } else if (event.key === "Enter" && activeOption && !activeOption.disabled) {
              event.preventDefault();
              choose(activeOption.value);
            }
          }}
        >
          {showSearch ? (
            <div className="scag-select__search-wrap">
              <input
                ref={searchRef}
                type="search"
                className="scag-select__search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                aria-controls={listboxId}
                aria-activedescendant={activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
              />
              {query ? <button type="button" className="scag-select__clear" onClick={() => { setQuery(""); setActiveIndex(0); }} aria-label="Clear search">×</button> : null}
            </div>
          ) : null}
          <div className="scag-select__list" id={listboxId} role="listbox" aria-label={ariaLabel || "Options"} aria-activedescendant={activeOption ? `${listboxId}-option-${activeIndex}` : undefined}>
            {filtered.length === 0 ? (
              <div className="scag-select__empty" role="status">{options.length ? "No matching options" : "No options available"}</div>
            ) : filtered.map((option, index) => (
              <button
                key={`${option.value}-${index}`}
                ref={(element) => { optionRefs.current[index] = element; }}
                id={`${listboxId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={option.value === selectedValue}
                disabled={option.disabled}
                className={`scag-select__option${option.value === selectedValue ? " scag-select__option--selected" : ""}${index === activeIndex ? " scag-select__option--active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option.value)}
              >{option.label}</button>
            ))}
          </div>
        </div>,
        triggerRef.current?.closest("dialog") ?? document.body,
      ) : null}
    </div>
  );
}
