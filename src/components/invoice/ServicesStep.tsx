"use client";

import { ChevronDown, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";

import {
  canWithhold,
  computeLine,
  computeTotals,
  formatMoney,
  formatRate,
  getRateKind,
  parseAmount,
  type DraftLine,
  type InvoiceDraft,
} from "@/lib/fbr/invoice-draft";
import {
  describeScheduleEntry,
  getServiceGroup,
  getServiceTitle,
  isLikelyScheduleEntry,
  SERVICE_CODES,
} from "@/lib/fbr/service-codes";
import type {
  InvoiceRate,
  InvoiceSaleType,
  InvoiceSchedule,
} from "@/lib/fbr/types";
import {
  ActionButton,
  Field,
  fieldId,
  Picker,
  Select,
  TextArea,
  TextInput,
  type PickerOption,
} from "./fields";

/** Undefined while loading. */
export type ScheduleState = InvoiceSchedule[] | "error" | undefined;

const SERVICE_OPTIONS: PickerOption[] = SERVICE_CODES.map(({ code, title }) => ({
  value: code,
  title,
  detail: getServiceGroup(code),
}));

const SALE_TYPE_TEXT: Record<string, { title: string; text: string }> = {
  services: {
    title: "Sales tax on services",
    text: "Charged under the Islamabad (ICT) services law.",
  },
  "services (fed in st mode)": {
    title: "Federal excise, sales tax mode",
    text: "For services that carry federal excise duty.",
  },
};

const RATE_ORDER = { percent: 0, exempt: 1, fixed: 2 };

function sortRates(rates: InvoiceRate[]): InvoiceRate[] {
  return [...rates].sort((a, b) => {
    const [first, second] = [getRateKind(a), getRateKind(b)];
    return (
      RATE_ORDER[first.kind] - RATE_ORDER[second.kind] ||
      (a.value ?? 0) - (b.value ?? 0)
    );
  });
}

function RadioCard({
  name,
  checked,
  onChoose,
  children,
  className = "",
}: {
  name: string;
  checked: boolean;
  onChoose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      className={`flex cursor-pointer gap-2.5 rounded-lg border has-focus-visible:ring-3 has-focus-visible:ring-accent/25 ${
        checked
          ? "border-accent bg-accent/8"
          : "border-(--control) bg-surface hover:border-accent"
      } ${className}`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChoose}
        className="mt-0.5 size-4 shrink-0 accent-(--accent)"
      />
      {children}
    </label>
  );
}

function ScheduleFields({
  line,
  schedules,
  onChange,
  onRetry,
}: {
  line: DraftLine;
  schedules: ScheduleState;
  onChange: (change: Partial<DraftLine>) => void;
  onRetry: () => void;
}) {
  const path = `lines.${line.id}`;
  const chosen = Array.isArray(schedules)
    ? schedules.find((schedule) => schedule.description === line.schedule)
    : undefined;

  const entryOptions = useMemo(() => {
    if (!chosen) return [];
    return chosen.entries
      .map((entry) => ({
        value: entry,
        title: describeScheduleEntry(chosen.description, entry) ?? entry,
        tag: isLikelyScheduleEntry(chosen.description, entry, line.serviceCode)
          ? "Likely"
          : undefined,
      }))
      .sort(
        (a, b) =>
          Number(Boolean(b.tag)) - Number(Boolean(a.tag)) ||
          a.value.localeCompare(b.value, "en", { numeric: true })
      );
  }, [chosen, line.serviceCode]);

  if (schedules === undefined) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle size={15} className="animate-spin" aria-hidden />
        Checking whether FBR needs a legal reference for this rate
      </p>
    );
  }
  if (schedules === "error") {
    return (
      <Field path={`${path}.schedule`} label="Tax schedule" guide="schedule">
        <p className="text-sm">
          FBR&apos;s schedule list didn&apos;t load.{" "}
          <button
            type="button"
            onClick={onRetry}
            className="font-medium text-accent underline underline-offset-2"
          >
            Try again
          </button>
        </p>
      </Field>
    );
  }
  if (schedules.length === 0) return null;

  const likely = entryOptions.filter((option) => option.tag);
  return (
    <div className="grid gap-x-5 gap-y-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <Field path={`${path}.schedule`} label="Tax schedule" guide="schedule">
        <Select
          path={`${path}.schedule`}
          value={line.schedule}
          onValue={(schedule) => onChange({ schedule, scheduleEntry: "" })}
        >
          <option value="" disabled>
            Choose one
          </option>
          {schedules.map((schedule) => (
            <option key={schedule.sroId} value={schedule.description}>
              {schedule.description}
            </option>
          ))}
        </Select>
      </Field>
      {chosen && (
        <Field
          path={`${path}.scheduleEntry`}
          label="Entry in the schedule"
          guide="scheduleEntry"
          hint={
            !line.scheduleEntry && likely.length > 0 ? (
              <>
                Likely for this service:{" "}
                {likely.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange({ scheduleEntry: option.value })}
                    className="mr-2 font-medium text-accent underline underline-offset-2"
                  >
                    {option.value} {option.title}
                  </button>
                ))}
              </>
            ) : undefined
          }
        >
          <Picker
            path={`${path}.scheduleEntry`}
            value={line.scheduleEntry}
            options={entryOptions}
            onValue={(scheduleEntry) => onChange({ scheduleEntry })}
            placeholder="Search by number or service"
          />
        </Field>
      )}
    </div>
  );
}

function LineEditor({
  line,
  rates,
  units,
  schedules,
  extrasHaveError,
  onChange,
  onRate,
  onRetrySchedules,
}: {
  line: DraftLine;
  rates: InvoiceRate[];
  units: string[];
  schedules: ScheduleState;
  extrasHaveError: boolean;
  onChange: (change: Partial<DraftLine>) => void;
  onRate: (rate: InvoiceRate) => void;
  onRetrySchedules: () => void;
}) {
  const path = `lines.${line.id}`;
  const amounts = computeLine(line);
  const kind = line.rate ? getRateKind(line.rate) : null;
  const hasExtras = [
    line.discount,
    line.furtherTax,
    line.extraTax,
    line.federalExcise,
  ].some((text) => text.trim());

  return (
    <div className="space-y-6">
      <Field path={`${path}.serviceCode`} label="Type of service" guide="serviceCode">
        <Picker
          path={`${path}.serviceCode`}
          value={line.serviceCode}
          options={SERVICE_OPTIONS}
          onValue={(serviceCode) => onChange({ serviceCode })}
          placeholder="Search, for example “construction”"
          allowCustom={(query) => /^\d{4}\.\d{4}$/.test(query)}
        />
      </Field>

      <Field path={`${path}.description`} label="Description" guide="description">
        <TextArea
          path={`${path}.description`}
          value={line.description}
          onValue={(description) => onChange({ description })}
          placeholder="Site supervision, Block C, December 2026"
        />
      </Field>

      <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-[minmax(0,0.6fr)_minmax(0,1.3fr)_minmax(0,1.1fr)]">
        <Field path={`${path}.quantity`} label="Quantity" guide="quantity">
          <TextInput
            path={`${path}.quantity`}
            inputMode="decimal"
            value={line.quantity}
            onValue={(quantity) => onChange({ quantity })}
          />
        </Field>
        <Field path={`${path}.unit`} label="Unit" guide="unit">
          <Select
            path={`${path}.unit`}
            value={line.unit}
            onValue={(unit) => onChange({ unit })}
          >
            {units.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          path={`${path}.unitPrice`}
          label="Price each, before tax"
          guide="unitPrice"
          className="col-span-2 sm:col-span-1"
        >
          <TextInput
            path={`${path}.unitPrice`}
            inputMode="decimal"
            prefix="Rs"
            value={line.unitPrice}
            onValue={(unitPrice) => onChange({ unitPrice })}
          />
        </Field>
      </div>

      <Field path={`${path}.rate`} label="Tax rate" guide="rate" group>
        <div className="flex flex-wrap gap-2">
          {sortRates(rates).map((rate) => (
            <RadioCard
              key={rate.rateId}
              name={`${path}.rate`}
              checked={line.rate?.rateId === rate.rateId}
              onChoose={() => onRate(rate)}
              className="min-h-11 items-center px-3.5 text-[15px] tabular-nums [&>input]:mt-0"
            >
              {formatRate(rate)}
            </RadioCard>
          ))}
        </div>
      </Field>

      {line.rate && (
        <ScheduleFields
          line={line}
          schedules={schedules}
          onChange={onChange}
          onRetry={onRetrySchedules}
        />
      )}

      <details
        open={hasExtras || extrasHaveError || undefined}
        className="group"
      >
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <ChevronDown
            size={15}
            aria-hidden
            className="-rotate-90 transition-transform group-open:rotate-0"
          />
          Discount and other taxes
        </summary>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6">
          {(
            [
              ["discount", "Discount"],
              ["furtherTax", "Further tax"],
              ["extraTax", "Extra tax"],
              ["federalExcise", "Federal excise"],
            ] as const
          ).map(([field, label]) => (
            <Field key={field} path={`${path}.${field}`} label={label} guide={field}>
              <TextInput
                path={`${path}.${field}`}
                inputMode="decimal"
                prefix="Rs"
                value={line[field]}
                onValue={(text) => onChange({ [field]: text })}
              />
            </Field>
          ))}
        </div>
      </details>

      {amounts.value > 0 && line.rate && (
        <p className="border-t border-border pt-4 text-sm text-muted-foreground tabular-nums">
          Rs {formatMoney(amounts.value)} before tax, plus Rs{" "}
          {formatMoney(amounts.salesTax)}{" "}
          {kind?.kind === "fixed"
            ? `tax (${parseAmount(line.quantity) ?? 0} × ${formatRate(line.rate)})`
            : `tax at ${line.rate.description}`}
          {amounts.otherTaxes > 0 &&
            `, plus Rs ${formatMoney(amounts.otherTaxes)} other taxes`}
          {". "}
          <span className="font-semibold text-foreground">
            Line total Rs {formatMoney(amounts.total)}
          </span>
        </p>
      )}
    </div>
  );
}

export default function ServicesStep({
  draft,
  saleTypes,
  units,
  openLine,
  lineHasError,
  extrasHaveError,
  schedulesFor,
  onSaleType,
  onOpenLine,
  onLine,
  onRate,
  onAddLine,
  onRemoveLine,
  onWithheld,
  onRetrySchedules,
}: {
  draft: InvoiceDraft;
  saleTypes: InvoiceSaleType[];
  units: string[];
  openLine: string | null;
  lineHasError: (id: string) => boolean;
  extrasHaveError: (id: string) => boolean;
  schedulesFor: (rate: InvoiceRate | null) => ScheduleState;
  onSaleType: (saleType: string) => void;
  onOpenLine: (id: string | null) => void;
  onLine: (id: string, change: Partial<DraftLine>) => void;
  onRate: (id: string, rate: InvoiceRate) => void;
  onAddLine: () => void;
  onRemoveLine: (id: string) => void;
  onWithheld: (withheld: boolean) => void;
  onRetrySchedules: (rate: InvoiceRate) => void;
}) {
  const rates =
    saleTypes.find((type) => type.description === draft.saleType)?.rates ?? [];
  const several = draft.lines.length > 1;

  return (
    <div className="space-y-8">
      <Field path="saleType" label="How are these services taxed?" guide="saleType" group>
        <div className="grid gap-2 sm:grid-cols-2">
          {saleTypes.map((type) => {
            const text = SALE_TYPE_TEXT[type.description.toLowerCase()];
            return (
              <RadioCard
                key={type.id}
                name="saleType"
                checked={draft.saleType === type.description}
                onChoose={() => onSaleType(type.description)}
                className="p-3.5"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">
                    {text?.title ?? type.description}
                  </span>
                  {text && (
                    <span className="block text-[13px] leading-snug text-muted-foreground">
                      {text.text}
                    </span>
                  )}
                </span>
              </RadioCard>
            );
          })}
        </div>
      </Field>

      <div className="divide-y divide-border border-t border-border">
        {draft.lines.map((line, index) => {
          const open = !several || openLine === line.id;
          const name =
            line.description.trim() ||
            getServiceTitle(line.serviceCode) ||
            "Not filled in yet";
          return (
            <section key={line.id} aria-label={`Service ${index + 1}`} className="py-5">
              {several && (
                <div className={`flex items-center gap-2 ${open ? "mb-5" : ""}`}>
                  <button
                    type="button"
                    onClick={() => onOpenLine(open ? null : line.id)}
                    aria-expanded={open}
                    aria-controls={`${fieldId(`lines.${line.id}`)}-panel`}
                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                  >
                    <ChevronDown
                      size={18}
                      aria-hidden
                      className={`shrink-0 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {index + 1}. {name}
                      </span>
                      {!open && lineHasError(line.id) && (
                        <span className="block text-[13px] text-(--bad)">
                          Needs attention
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      Rs {formatMoney(computeLine(line).total)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveLine(line.id)}
                    aria-label={`Remove service ${index + 1}`}
                    className="cursor-pointer rounded-lg p-2.5 text-muted-foreground hover:bg-(--bad-soft) hover:text-(--bad) focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <Trash2 size={17} aria-hidden />
                  </button>
                </div>
              )}
              {open && (
                <div id={`${fieldId(`lines.${line.id}`)}-panel`}>
                  <LineEditor
                    line={line}
                    rates={rates}
                    units={units}
                    schedules={schedulesFor(line.rate)}
                    extrasHaveError={extrasHaveError(line.id)}
                    onChange={(change) => onLine(line.id, change)}
                    onRate={(rate) => onRate(line.id, rate)}
                    onRetrySchedules={() => line.rate && onRetrySchedules(line.rate)}
                  />
                </div>
              )}
            </section>
          );
        })}
        <div className="pt-3">
          <ActionButton tone="quiet" compact onClick={onAddLine} className="-ml-3">
            <Plus size={17} aria-hidden />
            Add another service
          </ActionButton>
        </div>
      </div>

      {canWithhold(draft) && (
        <Field path="withheld" label="Sales tax withholding" guide="withheld">
          <label className="flex cursor-pointer items-start gap-3 text-[15px]">
            <input
              id={fieldId("withheld")}
              type="checkbox"
              checked={draft.withheld}
              onChange={(event) => onWithheld(event.target.checked)}
              className="mt-1 size-4 accent-(--accent)"
            />
            <span>
              The customer will withhold the sales tax and pay it to the
              government
              {draft.withheld && (
                <span className="block text-[13px] text-muted-foreground tabular-nums">
                  They pay you Rs {formatMoney(computeTotals(draft).payable)}.
                </span>
              )}
            </span>
          </label>
        </Field>
      )}
    </div>
  );
}
