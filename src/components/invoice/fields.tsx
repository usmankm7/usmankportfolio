"use client";

import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import { ChevronDown, CircleHelp, TriangleAlert } from "lucide-react";
import {
  createContext,
  useContext,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

import { FIELD_GUIDES, type FieldGuideKey } from "./guide-content";

type FormState = {
  errorFor: (path: string) => string | undefined;
  touch: (path: string) => void;
};

export const FormContext = createContext<FormState>({
  errorFor: () => undefined,
  touch: () => {},
});

export const fieldId = (path: string) => `field-${path}`;

const CONTROL =
  "w-full rounded-lg border bg-surface text-[15px] text-foreground outline-none transition-shadow placeholder:text-muted-foreground/70 focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent/20 disabled:bg-surface-elevated disabled:text-muted-foreground";

const controlClass = (error?: string) =>
  `${CONTROL} ${error ? "border-(--bad)" : "border-(--control)"}`;

/** Label, optional explanation behind "?", the control, then a hint or error. */
export function Field({
  path,
  label,
  guide,
  hint,
  optional = false,
  group = false,
  className = "",
  children,
}: {
  path: string;
  label: string;
  guide?: FieldGuideKey;
  hint?: ReactNode;
  optional?: boolean;
  /** For a set of radio buttons, which has no single control to label. */
  group?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [guideOpen, setGuideOpen] = useState(false);
  const error = useContext(FormContext).errorFor(path);
  const id = fieldId(path);
  const content = guide ? FIELD_GUIDES[guide] : null;
  const details: { what: string; where?: string; example?: string } | null =
    content;

  return (
    <div
      className={className}
      {...(group
        ? {
            role: "radiogroup",
            id,
            tabIndex: -1,
            "aria-labelledby": `${id}-label`,
            "aria-describedby": `${id}-note`,
          }
        : {})}
    >
      <div className="mb-1.5 flex min-h-6 items-center gap-1">
        {group ? (
          <span id={`${id}-label`} className="text-sm font-medium">
            {label}
          </span>
        ) : (
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
        )}
        {optional && (
          <span className="text-xs text-muted-foreground">(optional)</span>
        )}
        {details && (
          <button
            type="button"
            onClick={() => setGuideOpen((open) => !open)}
            aria-expanded={guideOpen}
            aria-label={`Help: ${label}`}
            className={`-my-1 rounded-full p-1.5 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-accent ${
              guideOpen ? "text-accent" : "text-muted-foreground"
            }`}
          >
            <CircleHelp size={15} aria-hidden />
          </button>
        )}
      </div>

      {details && guideOpen && (
        <div className="mb-2.5 max-w-prose space-y-1.5 border-l-2 border-accent py-0.5 pl-3 text-[13px] leading-relaxed text-muted-foreground">
          <p className="text-foreground">{details.what}</p>
          {details.where && <p>{details.where}</p>}
          {details.example && (
            <p>
              Example: <span className="text-foreground">{details.example}</span>
            </p>
          )}
        </div>
      )}

      {children}

      <div id={`${id}-note`} aria-live="polite">
        {error ? (
          <p className="mt-1.5 flex gap-1.5 text-[13px] leading-snug text-(--bad)">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
            {error}
          </p>
        ) : hint ? (
          <div className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
            {hint}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function useControl(path: string) {
  const { errorFor, touch } = useContext(FormContext);
  const error = errorFor(path);
  return {
    error,
    touch: () => touch(path),
    aria: {
      id: fieldId(path),
      "aria-invalid": Boolean(error),
      "aria-describedby": `${fieldId(path)}-note`,
    },
  };
}

export function TextInput({
  path,
  onValue,
  prefix,
  ...props
}: {
  path: string;
  onValue: (value: string) => void;
  prefix?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "prefix">) {
  const { aria, error, touch } = useControl(path);
  return (
    <div className="relative">
      {prefix && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
        >
          {prefix}
        </span>
      )}
      <input
        autoComplete="off"
        {...props}
        {...aria}
        onChange={(event) => onValue(event.target.value)}
        onBlur={(event) => {
          touch();
          props.onBlur?.(event);
        }}
        className={`${controlClass(error)} h-11 px-3 tabular-nums ${prefix ? "pl-9" : ""}`}
      />
    </div>
  );
}

export function TextArea({
  path,
  value,
  onValue,
  placeholder,
}: {
  path: string;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
}) {
  const { aria, error, touch } = useControl(path);
  return (
    <textarea
      {...aria}
      rows={2}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onValue(event.target.value)}
      onBlur={touch}
      className={`${controlClass(error)} block min-h-11 resize-y px-3 py-2.5`}
    />
  );
}

export function Select({
  path,
  onValue,
  children,
  ...props
}: {
  path: string;
  onValue: (value: string) => void;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const { aria, error, touch } = useControl(path);
  return (
    <div className="relative">
      <select
        {...props}
        {...aria}
        onChange={(event) => onValue(event.target.value)}
        onBlur={touch}
        className={`${controlClass(error)} h-11 appearance-none truncate pr-9 pl-3`}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        aria-hidden
        className="pointer-events-none absolute top-3.5 right-3 text-muted-foreground"
      />
    </div>
  );
}

export type PickerOption = {
  value: string;
  title: string;
  detail?: string;
  /** Short note such as "Likely", shown at the end of the row. */
  tag?: string;
};

const VISIBLE_OPTIONS = 60;

/** Searchable list. `allowCustom` accepts typed values that aren't listed. */
export function Picker({
  path,
  value,
  options,
  onValue,
  placeholder,
  allowCustom,
}: {
  path: string;
  value: string;
  options: PickerOption[];
  onValue: (value: string) => void;
  placeholder: string;
  allowCustom?: (query: string) => boolean;
}) {
  const [query, setQuery] = useState("");
  const { aria, error, touch } = useControl(path);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter((option) => {
    const text = `${option.value} ${option.title} ${option.detail ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const custom =
    allowCustom?.(query.trim()) &&
    !options.some((option) => option.value === query.trim())
      ? query.trim()
      : null;

  const display = (selected: string) => {
    const option = options.find((entry) => entry.value === selected);
    if (!option) return selected;
    return option.title === option.value
      ? option.value
      : `${option.value}  ${option.title}`;
  };

  return (
    <Combobox
      value={value}
      onChange={(next: string | null) => next && onValue(next)}
      onClose={() => setQuery("")}
      immediate
    >
      <div className="relative">
        <ComboboxInput
          {...aria}
          autoComplete="off"
          placeholder={placeholder}
          displayValue={display}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={touch}
          className={`${controlClass(error)} h-11 truncate pr-10 pl-3`}
        />
        <ComboboxButton
          aria-label="Show the list"
          className="absolute inset-y-0 right-0 px-3 text-muted-foreground"
        >
          <ChevronDown size={16} aria-hidden />
        </ComboboxButton>
      </div>
      <ComboboxOptions
        anchor={{ to: "bottom start", gap: 4 }}
        className="z-50 max-h-80! w-(--input-width) overflow-y-auto rounded-lg border border-border bg-surface p-1 text-foreground shadow-xl empty:invisible"
      >
        {custom && (
          <ComboboxOption
            value={custom}
            className="cursor-pointer rounded-md px-3 py-2 text-sm data-focus:bg-surface-elevated"
          >
            Use code <span className="font-mono">{custom}</span>
          </ComboboxOption>
        )}
        {matches.slice(0, VISIBLE_OPTIONS).map((option) => (
          <ComboboxOption
            key={option.value}
            value={option.value}
            className="flex cursor-pointer items-baseline gap-3 rounded-md px-3 py-2 data-focus:bg-surface-elevated data-selected:text-accent"
          >
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {option.value}
            </span>
            <span className="min-w-0 flex-1 text-sm">
              {option.title !== option.value && option.title}
              {option.detail && (
                <span className="block text-xs text-muted-foreground">
                  {option.detail}
                </span>
              )}
            </span>
            {option.tag && (
              <span className="shrink-0 rounded bg-(--ok-soft) px-1.5 py-0.5 text-xs font-medium text-(--ok)">
                {option.tag}
              </span>
            )}
          </ComboboxOption>
        ))}
        {matches.length > VISIBLE_OPTIONS && (
          <p className="px-3 py-2 text-xs text-muted-foreground">
            Keep typing to see the other {matches.length - VISIBLE_OPTIONS}.
          </p>
        )}
        {matches.length === 0 && !custom && (
          <p className="px-3 py-3 text-sm text-muted-foreground">
            Nothing matches “{query}”. Try a broader word.
          </p>
        )}
      </ComboboxOptions>
    </Combobox>
  );
}

const BUTTON_STYLES = {
  primary:
    "bg-accent text-accent-foreground hover:bg-accent/90 disabled:bg-muted disabled:text-muted-foreground",
  secondary:
    "border border-(--control) bg-surface text-foreground hover:border-accent hover:text-accent disabled:text-muted-foreground disabled:hover:border-(--control)",
  quiet: "text-accent hover:bg-accent/10 disabled:text-muted-foreground",
};

export function ActionButton({
  tone = "primary",
  compact = false,
  className = "",
  ...props
}: {
  tone?: keyof typeof BUTTON_STYLES;
  compact?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed ${
        compact ? "min-h-9 px-3 text-sm" : "min-h-11 px-5 text-[15px]"
      } ${BUTTON_STYLES[tone]} ${className}`}
    />
  );
}

const NOTICE_STYLES = {
  ok: "border-(--ok) bg-(--ok-soft)",
  warn: "border-(--warn) bg-(--warn-soft)",
  bad: "border-(--bad) bg-(--bad-soft)",
};

export function Notice({
  tone,
  title,
  children,
}: {
  tone: keyof typeof NOTICE_STYLES;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={tone === "ok" ? "status" : "alert"}
      className={`rounded-lg border-l-4 px-4 py-3.5 text-sm leading-relaxed text-foreground ${NOTICE_STYLES[tone]}`}
    >
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 space-y-2">{children}</div>}
    </div>
  );
}
