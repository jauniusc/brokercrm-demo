"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type SelectOption = { value: string; label: string; disabled: boolean; group: string | null };

export type SelectChangeEvent = { target: HTMLSelectElement; currentTarget: HTMLSelectElement };

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function collectOptions(children: ReactNode, group: string | null, out: SelectOption[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      label?: string;
      disabled?: boolean;
      children?: ReactNode;
    };
    if (child.type === "option") {
      const label = textOf(props.children);
      out.push({
        value: props.value !== undefined ? String(props.value) : label,
        label,
        disabled: Boolean(props.disabled),
        group,
      });
    } else if (child.type === "optgroup") {
      collectOptions(props.children, props.label ?? null, out);
    } else if (child.type === Fragment) {
      collectOptions(props.children, group, out);
    }
  });
  return out;
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Drop-in replacement for <select> with the app's own dropdown look. Takes
// the same <option>/<optgroup> children; a visually hidden real <select>
// keeps carrying name, value and `required`, so forms, FormData and
// handlers reading e.target.value / e.currentTarget.form work unchanged.
export function Select({
  name,
  value,
  defaultValue,
  onChange,
  className = "",
  required,
  disabled,
  id,
  title,
  autoFocus,
  children,
  "aria-label": ariaLabel,
}: {
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  title?: string;
  autoFocus?: boolean;
  children?: ReactNode;
  "aria-label"?: string;
}) {
  const options = collectOptions(children, null, []);
  const listId = useId();

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(
    defaultValue !== undefined ? String(defaultValue) : (options.find((o) => !o.disabled)?.value ?? ""),
  );
  const current = isControlled ? String(value) : internalValue;
  const selected = options.find((o) => o.value === current) ?? null;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef<HTMLSelectElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const showSearch = options.length > 8;
  const visible = query
    ? options.filter((o) => normalize(o.label).includes(normalize(query)))
    : options;
  const selectable = visible.filter((o) => !o.disabled);

  useEffect(() => {
    if (!position) return;

    const isInside = (target: EventTarget | null) =>
      target instanceof Node &&
      (panelRef.current?.contains(target) || triggerRef.current?.contains(target));

    function closeOnOutside(e: Event) {
      if (!isInside(e.target)) setPosition(null);
    }

    document.addEventListener("pointerdown", closeOnOutside);
    window.addEventListener("scroll", closeOnOutside, true);
    window.addEventListener("resize", closeOnOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      window.removeEventListener("scroll", closeOnOutside, true);
      window.removeEventListener("resize", closeOnOutside);
    };
  }, [position]);

  useEffect(() => {
    if (!position) return;
    panelRef.current?.querySelector('[data-highlighted="true"]')?.scrollIntoView({ block: "nearest" });
  }, [highlight, position]);

  function open() {
    if (disabled || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.max(rect.width, 200);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 280 && rect.top > spaceBelow;
    const maxHeight = Math.max(160, Math.min(340, (openUp ? rect.top : spaceBelow) - 16));
    setPosition(
      openUp
        ? { left, width, maxHeight, bottom: window.innerHeight - rect.top + 4 }
        : { left, width, maxHeight, top: rect.bottom + 4 },
    );
    setQuery("");
    setHighlight(Math.max(0, options.filter((o) => !o.disabled).findIndex((o) => o.value === current)));
  }

  function closeAndFocus() {
    setPosition(null);
    triggerRef.current?.focus();
  }

  function choose(option: SelectOption) {
    if (option.disabled) return;
    closeAndFocus();
    if (option.value === current) return;
    if (!isControlled) setInternalValue(option.value);
    const select = hiddenRef.current;
    if (select) {
      select.value = option.value;
      onChange?.({ target: select, currentTarget: select });
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (!position) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlight((h) => Math.min(h + 1, selectable.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setHighlight(0);
        break;
      case "End":
        e.preventDefault();
        setHighlight(selectable.length - 1);
        break;
      case "Enter":
        e.preventDefault();
        if (selectable[highlight]) choose(selectable[highlight]);
        break;
      case "Escape":
        // Kept from reaching surrounding popovers/modals, which close on Escape too.
        e.preventDefault();
        e.stopPropagation();
        closeAndFocus();
        break;
      case "Tab":
        setPosition(null);
        break;
    }
  }

  const stretches =
    /(^|\s)(w-full|field-input|flex-1)(\s|$)/.test(className) && !/(^|\s)w-auto(\s|$)/.test(className);
  const renderedOptions: ReactNode[] = [];
  let lastGroup: string | null = null;
  visible.forEach((option, index) => {
    if (option.group !== lastGroup) {
      if (option.group) {
        renderedOptions.push(
          <div
            key={`group-${index}`}
            className="px-3 pt-2.5 pb-1 text-[11px] font-semibold tracking-wide text-navy-950/40 uppercase"
          >
            {option.group}
          </div>,
        );
      }
      lastGroup = option.group;
    }

    const selectableIndex = selectable.indexOf(option);
    const isSelected = option.value === current;
    const isHighlighted = selectableIndex >= 0 && selectableIndex === highlight;

    renderedOptions.push(
      <div
        key={`option-${index}`}
        role="option"
        aria-selected={isSelected}
        aria-disabled={option.disabled}
        data-highlighted={isHighlighted}
        onMouseEnter={() => selectableIndex >= 0 && setHighlight(selectableIndex)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => choose(option)}
        className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${
          option.disabled
            ? "cursor-default text-navy-950/35"
            : `cursor-pointer ${isHighlighted ? "bg-navy-50" : ""}`
        } ${isSelected ? "font-semibold text-navy-950" : ""}`}
      >
        <span className="min-w-0 truncate">{option.label}</span>
        {isSelected && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} className="h-4 w-4 shrink-0 text-navy-900">
            <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
          </svg>
        )}
      </div>,
    );
  });

  return (
    <div className={`relative ${stretches ? "block w-full min-w-0" : "inline-block"}`}>
      <select
        ref={hiddenRef}
        name={name}
        value={current}
        onChange={() => {}}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      >
        {options.map((option, index) => (
          <option key={index} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        id={id}
        title={title}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={position !== null}
        aria-controls={position ? listId : undefined}
        onClick={() => (position ? setPosition(null) : open())}
        onKeyDown={handleKeyDown}
        className={`${className} inline-flex w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={`min-w-0 truncate ${selected?.disabled ? "opacity-50" : ""}`}>
          {selected?.label ?? options[0]?.label ?? ""}
        </span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          className={`h-3.5 w-3.5 shrink-0 opacity-50 transition-transform ${position ? "rotate-180" : ""}`}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {position && (
        <div
          ref={panelRef}
          style={position}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[60] flex flex-col overflow-hidden rounded-xl border border-navy-900/10 bg-white text-sm font-normal text-navy-950 shadow-xl"
        >
          {showSearch && (
            <div className="border-b border-navy-900/[0.06] p-2">
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlight(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ieškoti..."
                className="w-full rounded-lg border border-navy-900/10 px-2.5 py-1.5 text-sm outline-none focus:border-navy-500"
              />
            </div>
          )}
          <div id={listId} role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1">
            {renderedOptions}
            {visible.length === 0 && <p className="px-3 py-2 text-xs text-navy-950/40">Nieko nerasta</p>}
          </div>
        </div>
      )}
    </div>
  );
}
