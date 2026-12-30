"use client";

import { ArrowLeft, ArrowRight, Check, CircleHelp, Copy, FileText, History, Lock, Plus, Printer, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ThemeToggle from "@/components/ui/ThemeToggle";
import { BLANK_SELLER } from "@/lib/fbr/company";
import {
  computeTotals,
  createDraft,
  createExampleDraft,
  createLine,
  formatMoney,
  getRateKind,
  getStepForField,
  interpretSend,
  isRegistrationNumber,
  nextLineId,
  normalizeRegistrationNumber,
  toFbrInvoice,
  validateDraft,
  type InvoiceDraft,
  type InvoiceStep,
  type IssuedInvoice,
  type SendOutcome,
  type SendProblem,
} from "@/lib/fbr/invoice-draft";
import { formatKarachiDate } from "@/lib/fbr/sandbox";
import type { FbrEnvironment, FbrMode, InvoiceRate, InvoiceSaleType } from "@/lib/fbr/types";
import { LookupError } from "./api";
import CustomerStep, { type CustomerLookup } from "./CustomerStep";
import { Drawer, GuideDrawer, HistoryDrawer } from "./Drawer";
import { ActionButton, fieldId, FormContext, Notice } from "./fields";
import InvoicePaper from "./InvoicePaper";
import SendStep from "./SendStep";
import ServicesStep, { type ScheduleState } from "./ServicesStep";
import type { InvoiceStorage } from "./storage";
import type { Session } from "./UnlockScreen";

type Step = InvoiceStep | "send";

const STEPS: { id: Step; tab: string; title: string }[] = [
  { id: "customer", tab: "Customer", title: "Who is the invoice for?" },
  { id: "services", tab: "Services", title: "What did you provide?" },
  { id: "send", tab: "Check and send", title: "Check and send to FBR" },
];

const EXTRA_FIELDS = ["discount", "furtherTax", "extraTax", "federalExcise"];
const LOOKUP_DELAY_MS = 600;
const RECENT_CUSTOMERS = 5;

function defaultSaleType(saleTypes: InvoiceSaleType[]): string {
  const plain = saleTypes.find((type) => /^services$/i.test(type.description));
  return (plain ?? saleTypes[0])?.description ?? "";
}

/** Date inputs report half-typed years such as 0202, so those are ignored. */
function isUsableDate(date: string): boolean {
  return /^20\d{2}-\d{2}-\d{2}$/.test(date) && date <= formatKarachiDate();
}

/** Drop choices FBR does not offer for the sale type and date in use. */
function keepOfferedRates(
  draft: InvoiceDraft,
  saleTypes: InvoiceSaleType[]
): InvoiceDraft {
  const rates =
    saleTypes.find((type) => type.description === draft.saleType)?.rates ?? [];
  return {
    ...draft,
    lines: draft.lines.map((line) =>
      !line.rate || rates.some((rate) => rate.rateId === line.rate?.rateId)
        ? line
        : { ...line, rate: null, schedule: "", scheduleEntry: "" }
    ),
  };
}

export default function Workspace({
  session,
  environment,
  basePath,
  storage,
  onLock,
}: {
  session: Session;
  environment: FbrEnvironment;
  basePath: string;
  storage: InvoiceStorage;
  onLock: (message: string | null) => void;
}) {
  const { api } = session;
  const [lists, setLists] = useState({
    date: session.date,
    options: session.options,
  });
  const { options } = lists;
  const seller = options.seller ?? BLANK_SELLER;

  const blankDraft = () =>
    createDraft(formatKarachiDate(), defaultSaleType(options.saleTypes));

  const [draft, setDraft] = useState<InvoiceDraft>(
    () => storage.loadDraft() ?? blankDraft()
  );
  const [outcome, setOutcome] = useState<SendOutcome | null>(() => {
    const pending = storage.loadPending();
    return pending
      ? {
          kind: "unknown",
          message: "The page closed before FBR answered.",
        }
      : null;
  });
  const [step, setStep] = useState<Step>(() =>
    storage.loadPending() ? "send" : "customer"
  );
  const [history, setHistory] = useState(() => storage.loadHistory());
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [attempted, setAttempted] = useState<ReadonlySet<Step>>(new Set());
  const [openLine, setOpenLine] = useState<string | null>(
    () => draft.lines.at(-1)?.id ?? null
  );
  const [lookup, setLookup] = useState<CustomerLookup | null>(null);
  const [schedules, setSchedules] = useState<
    Record<string, ScheduleState>
  >({});
  const [sending, setSending] = useState<FbrMode | null>(null);
  const [lastResponse, setLastResponse] = useState<unknown>(null);
  const [receipt, setReceipt] = useState<{
    invoice: IssuedInvoice;
    fresh: boolean;
  } | null>(null);
  const [drawer, setDrawer] = useState<"guide" | "history" | "paper" | null>(null);

  // State updates too late to stop a double click, so a ref does.
  const sendingNow = useRef(false);
  const lookupTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestNumber = useRef("");
  const requestedSchedules = useRef(new Set<string>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const today = formatKarachiDate();

  useEffect(() => storage.saveDraft(draft), [draft, storage]);
  useEffect(() => () => clearTimeout(lookupTimer.current), []);

  useEffect(() => {
    if (sending !== "submit") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  /** Any change makes an earlier FBR answer out of date. */
  const edit = useCallback((change: (draft: InvoiceDraft) => InvoiceDraft) => {
    setDraft(change);
    // An unanswered submission stays on screen until the user settles it.
    setOutcome((old) => (old?.kind === "unknown" ? old : null));
  }, []);

  const handleLocked = useCallback(
    (error: unknown) => {
      if (error instanceof LookupError && error.locked) onLock(error.message);
    },
    [onLock]
  );

  const fetchSchedules = useCallback(
    async (rateId: number, date: string): Promise<void> => {
      const key = `${rateId}:${date}`;
      if (!isUsableDate(date) || requestedSchedules.current.has(key)) return;
      requestedSchedules.current.add(key);

      let loaded: ScheduleState;
      try {
        loaded = await api.loadSchedules(rateId, date);
      } catch (error) {
        requestedSchedules.current.delete(key);
        handleLocked(error);
        loaded = "error";
      }

      setSchedules((old) => ({ ...old, [key]: loaded }));
      if (loaded !== "error" && loaded.length === 1) {
        const [{ description }] = loaded;
        setDraft((old) => ({
          ...old,
          lines: old.lines.map((line) =>
            line.rate?.rateId === rateId && !line.schedule
              ? { ...line, schedule: description }
              : line
          ),
        }));
      }
    },
    [api, handleLocked]
  );

  const ratesInUse = [
    ...new Set(draft.lines.flatMap((line) => line.rate?.rateId ?? [])),
  ].join(",");
  useEffect(() => {
    // Deferred so that every state change happens after an answer arrives.
    const timer = setTimeout(() => {
      for (const rateId of ratesInUse.split(",").filter(Boolean)) {
        void fetchSchedules(Number(rateId), draft.date);
      }
    });
    return () => clearTimeout(timer);
  }, [ratesInUse, draft.date, fetchSchedules]);

  const errors = useMemo(
    () =>
      validateDraft(draft, {
        today,
        sellerNumber: seller.sellerNTNCNIC,
        rateNeedsSchedule: (rateId) => {
          const known = schedules[`${rateId}:${draft.date}`];
          return Array.isArray(known) ? known.length > 0 : undefined;
        },
      }),
    [draft, today, seller.sellerNTNCNIC, schedules]
  );

  const missing: SendProblem[] = Object.entries(errors).map(
    ([field, message]) => {
      const line = /^lines\.(\w+)\./.exec(field);
      const position = draft.lines.findIndex((entry) => entry.id === line?.[1]);
      return {
        field,
        message:
          line && draft.lines.length > 1
            ? `Service ${position + 1}: ${message}`
            : message,
      };
    }
  );

  const form = {
    errorFor: (path: string) => {
      const rejected =
        outcome?.kind === "rejected"
          ? outcome.problems.find((problem) => problem.field === path)?.message
          : undefined;
      const visible = touched.has(path) || attempted.has(getStepForField(path));
      return rejected ?? (visible ? errors[path] : undefined);
    },
    touch: (path: string) =>
      setTouched((old) => (old.has(path) ? old : new Set(old).add(path))),
  };

  function goTo(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }

  function focusField(path: string) {
    const target = getStepForField(path);
    const line = /^lines\.(\w+)\./.exec(path);
    setAttempted((old) => new Set(old).add(target));
    setStep(target);
    if (line) setOpenLine(line[1]);
    // Two frames: one for the step to render, one for its panels to open.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        // Schedule fields are hidden for rates that need none, so an answer
        // about them points at the rate instead.
        const element =
          document.getElementById(fieldId(path)) ??
          (line && document.getElementById(fieldId(`lines.${line[1]}.rate`)));
        element?.scrollIntoView({ block: "center" });
        element?.focus({ preventScroll: true });
      })
    );
  }

  function continueFrom(current: InvoiceStep, next: Step) {
    const first = Object.keys(errors).find(
      (path) => getStepForField(path) === current
    );
    if (first) focusField(first);
    else goTo(next);
  }

  function changeNumber(text: string) {
    const wasSetByFbr = lookup?.status === "done";
    edit((old) => ({
      ...old,
      customer: {
        ...old.customer,
        number: text,
        registration: wasSetByFbr ? "" : old.customer.registration,
      },
    }));
    clearTimeout(lookupTimer.current);
    setLookup(null);
    const number = normalizeRegistrationNumber(text);
    latestNumber.current = number;
    if (isRegistrationNumber(number)) {
      lookupTimer.current = setTimeout(() => findCustomer(number), LOOKUP_DELAY_MS);
    }
  }

  async function findCustomer(number: string) {
    latestNumber.current = number;
    setLookup({ number, status: "loading" });
    try {
      const { registrationType } = await api.lookupCustomer(number);
      if (latestNumber.current !== number) return;
      if (registrationType !== "Registered" && registrationType !== "Unregistered") {
        setLookup({ number, status: "error" });
        return;
      }
      setLookup({ number, status: "done", registration: registrationType });
      edit((old) => ({
        ...old,
        customer: { ...old.customer, registration: registrationType },
      }));
    } catch (error) {
      if (latestNumber.current === number) setLookup({ number, status: "error" });
      handleLocked(error);
    }
  }

  async function refreshLists() {
    const { date } = draft;
    if (!isUsableDate(date) || date === lists.date) return;
    try {
      const next = await api.loadOptions(date);
      setLists({ date, options: next });
      edit((old) => keepOfferedRates(old, next.saleTypes));
    } catch (error) {
      // Today's lists stay in use. FBR's check still tests the chosen date.
      handleLocked(error);
    }
  }

  function chooseRate(id: string, rate: InvoiceRate) {
    const known = schedules[`${rate.rateId}:${draft.date}`];
    const kind = getRateKind(rate);
    edit((old) => ({
      ...old,
      lines: old.lines.map((line) =>
        line.id === id
          ? {
              ...line,
              rate,
              schedule:
                Array.isArray(known) && known.length === 1
                  ? known[0].description
                  : "",
              scheduleEntry: "",
              ...(kind.kind === "fixed" && kind.unit ? { unit: kind.unit } : {}),
            }
          : line
      ),
    }));
  }

  function addLine() {
    const id = nextLineId(draft.lines);
    edit((old) => ({
      ...old,
      lines: [...old.lines, createLine(id, old.lines.at(-1))],
    }));
    setAttempted((old) => {
      const next = new Set(old);
      next.delete("services");
      return next;
    });
    setOpenLine(id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.getElementById(fieldId(`lines.${id}.description`))?.focus()
      )
    );
  }

  function startDraft(next: InvoiceDraft) {
    clearTimeout(lookupTimer.current);
    setDraft(next);
    setOutcome(null);
    setLastResponse(null);
    setTouched(new Set());
    setAttempted(new Set());
    setLookup(null);
    setOpenLine(next.lines.at(-1)?.id ?? null);
    setReceipt(null);
    goTo("customer");
    const number = normalizeRegistrationNumber(next.customer.number);
    if (isRegistrationNumber(number)) void findCustomer(number);
  }

  async function send(mode: FbrMode) {
    if (sendingNow.current) return;
    if (mode === "submit" && storage.loadPending()) {
      setOutcome({
        kind: "unknown",
        message: "An invoice sent from another tab hasn't had an answer yet.",
      });
      return;
    }
    sendingNow.current = true;
    setSending(mode);
    if (mode === "submit") {
      storage.savePending({
        startedAt: new Date().toISOString(),
        customer: draft.customer.name,
        total: computeTotals(draft).total,
      });
    }

    const body = await api.send(mode, toFbrInvoice(draft, BLANK_SELLER));
    const result = interpretSend(mode, body, draft);
    setLastResponse(body);
    sendingNow.current = false;
    setSending(null);
    if (result.kind !== "unknown") storage.savePending(null);

    if (result.kind === "locked") {
      onLock(result.message);
      return;
    }
    if (result.kind !== "accepted") {
      setOutcome(result);
      return;
    }

    const invoice: IssuedInvoice = {
      invoiceNumber: result.invoiceNumber,
      issuedAt: result.issuedAt,
      environment,
      seller,
      draft,
    };
    const nextHistory = [invoice, ...storage.loadHistory()];
    storage.saveHistory(nextHistory);
    setHistory(nextHistory);
    setDraft(blankDraft());
    setOutcome(null);
    setReceipt({ invoice, fresh: true });
  }

  function resolveUnknown(recorded: boolean) {
    storage.savePending(null);
    if (recorded) startDraft(blankDraft());
    else setOutcome(null);
  }

  const recentCustomers = useMemo(() => {
    const seen = new Set<string>();
    return history
      .map((invoice) => invoice.draft.customer)
      .filter((customer) => {
        const key = customer.number || customer.name.toLowerCase();
        return seen.has(key) ? false : Boolean(seen.add(key));
      })
      .slice(0, RECENT_CUSTOMERS);
  }, [history]);

  const isUntouched =
    !draft.customer.name && !draft.customer.number && !draft.lines[0].unitPrice;
  const isFrozen = sending !== null || outcome?.kind === "unknown";
  const current = STEPS.find((entry) => entry.id === step) ?? STEPS[0];
  const isComplete = (id: Step) =>
    id !== "send" && !Object.keys(errors).some((path) => getStepForField(path) === id);
  const paper = <InvoicePaper draft={draft} seller={seller} environment={environment} />;

  return (
    <FormContext value={form}>
      <div className="border-b border-border bg-surface print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-4 sm:px-8">
          <p className="invoice-display mr-1 text-[0.95rem] font-bold whitespace-nowrap sm:mr-2 sm:text-lg">
            Sales invoices
          </p>
          <span
            className={`mr-auto rounded px-2 py-0.5 text-xs font-medium ${
              environment === "sandbox"
                ? "bg-(--warn-soft) text-(--warn)"
                : "bg-(--ok-soft) text-(--ok)"
            }`}
          >
            {environment === "sandbox" ? "Sandbox" : "Live"}
          </span>
          <ToolButton
            icon={<History size={18} aria-hidden />}
            label="Sent"
            disabled={isFrozen}
            onClick={() => setDrawer("history")}
          />
          <ToolButton
            icon={<CircleHelp size={18} aria-hidden />}
            label="Guide"
            onClick={() => setDrawer("guide")}
          />
          <ThemeToggle />
          <ToolButton
            icon={<Lock size={17} aria-hidden />}
            label="Lock"
            disabled={sending !== null}
            onClick={() => onLock(null)}
          />
        </div>
      </div>

      {receipt ? (
        <Receipt
          invoice={receipt.invoice}
          fresh={receipt.fresh}
          onNew={() => startDraft(blankDraft())}
          onReuse={() =>
            startDraft({
              ...receipt.invoice.draft,
              date: formatKarachiDate(),
            })
          }
          onBack={receipt.fresh ? undefined : () => setReceipt(null)}
        />
      ) : (
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-x-14 px-4 pt-6 pb-32 sm:px-8 sm:pt-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:pb-16 print:block print:p-0">
          <div className="mx-auto w-full max-w-2xl lg:mx-0 print:hidden">
            <nav aria-label="Steps">
              <ol className="grid grid-cols-3 gap-2 sm:gap-3">
                {STEPS.map((entry, index) => {
                  const active = entry.id === step;
                  const done = isComplete(entry.id);
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => goTo(entry.id)}
                        disabled={isFrozen}
                        aria-current={active ? "step" : undefined}
                        className={`flex w-full cursor-pointer items-start gap-2 border-t-3 pt-2.5 pb-1 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default ${
                          active
                            ? "border-accent font-semibold"
                            : `text-muted-foreground hover:text-foreground ${done ? "border-accent/45" : "border-border"}`
                        }`}
                      >
                        <span className="flex h-5 w-4 shrink-0 items-center tabular-nums">
                          {done ? (
                            <Check size={15} className="text-accent" aria-label="Complete" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        {entry.tab}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="mt-8 mb-7 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="invoice-display text-2xl leading-tight font-bold outline-none sm:text-[1.75rem]"
              >
                {current.title}
              </h1>
              {step === "customer" &&
                (isUntouched
                  ? environment === "sandbox" && (
                      <ActionButton
                        tone="secondary"
                        compact
                        onClick={() =>
                          startDraft(
                            createExampleDraft(
                              formatKarachiDate(),
                              defaultSaleType(options.saleTypes),
                              options.saleTypes.find(
                                (type) =>
                                  type.description === defaultSaleType(options.saleTypes)
                              )?.rates ?? []
                            )
                          )
                        }
                      >
                        Fill with an example
                      </ActionButton>
                    )
                  : (
                      <ActionButton
                        tone="quiet"
                        compact
                        onClick={() => {
                          if (window.confirm("Clear everything in this draft?")) {
                            startDraft(blankDraft());
                          }
                        }}
                      >
                        <RotateCcw size={15} aria-hidden />
                        Start over
                      </ActionButton>
                    ))}
            </div>

            {step === "customer" && (
              <CustomerStep
                draft={draft}
                today={today}
                provinces={options.provinces}
                recentCustomers={recentCustomers}
                lookup={lookup}
                onEdit={edit}
                onNumber={changeNumber}
                onRetryLookup={() => lookup && findCustomer(lookup.number)}
                onDateSettled={refreshLists}
              />
            )}

            {step === "services" && (
              <ServicesStep
                draft={draft}
                saleTypes={options.saleTypes}
                units={options.units}
                openLine={openLine}
                lineHasError={(id) =>
                  attempted.has("services") &&
                  Object.keys(errors).some((path) => path.startsWith(`lines.${id}.`))
                }
                extrasHaveError={(id) =>
                  EXTRA_FIELDS.some((field) => errors[`lines.${id}.${field}`])
                }
                schedulesFor={(rate) =>
                  rate ? schedules[`${rate.rateId}:${draft.date}`] : undefined
                }
                onSaleType={(saleType) =>
                  edit((old) =>
                    keepOfferedRates({ ...old, saleType }, options.saleTypes)
                  )
                }
                onOpenLine={setOpenLine}
                onLine={(id, change) =>
                  edit((old) => ({
                    ...old,
                    lines: old.lines.map((line) =>
                      line.id === id ? { ...line, ...change } : line
                    ),
                  }))
                }
                onRate={chooseRate}
                onAddLine={addLine}
                onRemoveLine={(id) => {
                  const lines = draft.lines.filter((line) => line.id !== id);
                  edit((old) => ({
                    ...old,
                    lines: old.lines.filter((line) => line.id !== id),
                  }));
                  if (openLine === id) setOpenLine(lines.at(-1)?.id ?? null);
                }}
                onWithheld={(withheld) => edit((old) => ({ ...old, withheld }))}
                onRetrySchedules={(rate) => {
                  setSchedules((old) => ({
                    ...old,
                    [`${rate.rateId}:${draft.date}`]: undefined,
                  }));
                  void fetchSchedules(rate.rateId, draft.date);
                }}
              />
            )}

            {step === "send" && (
              <>
                <SendStep
                  draft={draft}
                  environment={environment}
                  missing={missing}
                  outcome={outcome}
                  sending={sending}
                  onEdit={goTo}
                  onFix={focusField}
                  onCheck={() => send("validate")}
                  onSubmit={() => send("submit")}
                  onResolveUnknown={resolveUnknown}
                />
                <TechnicalDetails
                  sent={toFbrInvoice(draft, seller)}
                  received={lastResponse}
                  consoleHref={environment === "sandbox" ? `${basePath}/console` : null}
                />
              </>
            )}

            {step !== "send" && (
              <div className="mt-10 flex items-center justify-between gap-4 border-t border-border pt-6">
                {step === "services" ? (
                  <ActionButton tone="quiet" onClick={() => goTo("customer")} className="-ml-5">
                    <ArrowLeft size={17} aria-hidden />
                    Customer
                  </ActionButton>
                ) : (
                  <span />
                )}
                <ActionButton
                  onClick={() =>
                    step === "customer"
                      ? continueFrom("customer", "services")
                      : continueFrom("services", "send")
                  }
                >
                  {step === "customer" ? "Continue to services" : "Review invoice"}
                  <ArrowRight size={17} aria-hidden />
                </ActionButton>
              </div>
            )}
          </div>

          <aside aria-label="Invoice preview" className="hidden lg:block print:block">
            <div className="sticky top-6 -mx-6 max-h-[calc(100vh-3rem)] overflow-y-auto px-6 pt-2 pb-12 print:static print:m-0 print:max-h-none print:overflow-visible print:p-0">
              {paper}
            </div>
          </aside>

          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-surface px-4 py-3 sm:px-8 lg:hidden print:hidden">
            <p className="min-w-0 tabular-nums">
              <span className="block text-xs text-muted-foreground">Invoice total</span>
              <span className="block truncate text-lg leading-tight font-semibold">
                Rs {formatMoney(computeTotals(draft).total)}
              </span>
            </p>
            <ActionButton tone="secondary" compact onClick={() => setDrawer("paper")}>
              <FileText size={16} aria-hidden />
              See invoice
            </ActionButton>
          </div>
        </div>
      )}

      <GuideDrawer open={drawer === "guide"} onClose={() => setDrawer(null)} />
      <HistoryDrawer
        open={drawer === "history"}
        history={history}
        onClose={() => setDrawer(null)}
        onSelect={(invoice) => {
          setDrawer(null);
          setReceipt({ invoice, fresh: false });
          window.scrollTo({ top: 0 });
        }}
        onClear={() => {
          if (window.confirm("Remove this list from this browser? The invoices stay in IRIS.")) {
            storage.saveHistory([]);
            setHistory([]);
          }
        }}
      />
      <Drawer title="Invoice so far" open={drawer === "paper"} onClose={() => setDrawer(null)}>
        {paper}
      </Drawer>
    </FormContext>
  );
}

function ToolButton({
  icon,
  label,
  ...props
}: {
  icon: React.ReactNode;
  label: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-surface-elevated hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
    >
      {icon}
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionButton
      tone="secondary"
      compact
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard blocked. The text is on the page and can be selected.
        }
      }}
    >
      {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      {copied ? "Copied" : label}
    </ActionButton>
  );
}

function TechnicalDetails({
  sent,
  received,
  consoleHref,
}: {
  sent: unknown;
  received: unknown;
  consoleHref: string | null;
}) {
  const block = (value: unknown) => (
    <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-surface-elevated p-3 font-mono text-xs leading-relaxed">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
  return (
    <details className="mt-10 border-t border-border pt-5 text-sm">
      <summary className="w-fit cursor-pointer font-medium text-muted-foreground hover:text-foreground">
        Technical details
      </summary>
      <div className="mt-4 space-y-5">
        <div>
          <p className="font-medium">Data for FBR</p>
          {block(sent)}
        </div>
        {received !== null && (
          <div>
            <p className="font-medium">Last answer</p>
            {block(received)}
          </div>
        )}
        {consoleHref && (
          <Link
            href={consoleHref}
            target="_blank"
            className="inline-block text-accent underline underline-offset-2"
          >
            Open the JSON test console
          </Link>
        )}
      </div>
    </details>
  );
}

function Receipt({
  invoice,
  fresh,
  onNew,
  onReuse,
  onBack,
}: {
  invoice: IssuedInvoice;
  fresh: boolean;
  onNew: () => void;
  onReuse: () => void;
  onBack?: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const isSandbox = invoice.environment === "sandbox";

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,580px)] lg:gap-16 print:block print:p-0">
      <div className="lg:sticky lg:top-12 print:hidden">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="invoice-display text-3xl leading-tight font-bold text-balance outline-none"
        >
          {fresh ? "FBR accepted the invoice" : "Sent invoice"}
        </h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {isSandbox
            ? "This was recorded in FBR's sandbox, so it is a test and not a real tax invoice."
            : "Give the customer this invoice, printed or as a PDF."}
        </p>
        <p className="mt-6 text-sm text-muted-foreground">FBR invoice number</p>
        <p className="mt-1 mb-3 font-mono text-lg font-medium break-all">
          {invoice.invoiceNumber}
        </p>
        <CopyButton text={invoice.invoiceNumber} label="Copy number" />

        <div className="mt-8 flex flex-wrap gap-3">
          <ActionButton onClick={() => window.print()}>
            <Printer size={17} aria-hidden />
            Print or save PDF
          </ActionButton>
          <ActionButton tone="secondary" onClick={onNew}>
            <Plus size={17} aria-hidden />
            New invoice
          </ActionButton>
        </div>
        <div className="mt-3 -ml-3 flex flex-wrap gap-x-1">
          <ActionButton tone="quiet" compact onClick={onReuse}>
            Make a similar invoice
          </ActionButton>
          {onBack && (
            <ActionButton tone="quiet" compact onClick={onBack}>
              Back to my draft
            </ActionButton>
          )}
        </div>
        {!isSandbox && (
          <div className="mt-8">
            <Notice tone="warn" title="FBR's logo is missing from this print">
              <p>
                FBR requires its Digital Invoicing logo on every printed
                invoice. It hasn&apos;t been added to this page yet.
              </p>
            </Notice>
          </div>
        )}
      </div>

      <InvoicePaper
        draft={invoice.draft}
        seller={invoice.seller}
        environment={invoice.environment}
        issued={invoice}
        animate={fresh}
        className="sm:text-[13px]"
      />
    </div>
  );
}
