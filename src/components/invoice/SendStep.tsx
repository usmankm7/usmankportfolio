"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { LoaderCircle, Send, ShieldCheck } from "lucide-react";
import { useState } from "react";

import {
  computeLine,
  computeTotals,
  formatMoney,
  normalizeRegistrationNumber,
  type InvoiceDraft,
  type InvoiceStep,
  type SendOutcome,
  type SendProblem,
} from "@/lib/fbr/invoice-draft";
import type { FbrEnvironment, FbrMode } from "@/lib/fbr/types";
import { ActionButton, Notice } from "./fields";
import { formatDate, titleCase } from "./InvoicePaper";

function Problems({
  problems,
  onFix,
}: {
  problems: SendProblem[];
  onFix: (field: string) => void;
}) {
  return (
    <ul className="space-y-2">
      {problems.map((problem, index) => (
        <li key={index} className="flex items-start justify-between gap-4">
          <span className="min-w-0 break-words">{problem.message}</span>
          {problem.field && (
            <button
              type="button"
              onClick={() => problem.field && onFix(problem.field)}
              className="shrink-0 cursor-pointer font-medium underline underline-offset-2"
            >
              Fix this
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Section({
  title,
  onEdit,
  disabled,
  children,
}: {
  title: string;
  onEdit: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0 flex-1">
        <h3 className="text-sm text-muted-foreground">{title}</h3>
        <div className="mt-1 text-[15px] leading-relaxed">{children}</div>
      </div>
      <ActionButton
        tone="quiet"
        compact
        disabled={disabled}
        onClick={onEdit}
        aria-label={`Edit ${title.toLowerCase()}`}
        className="-mt-2 -mr-3"
      >
        Edit
      </ActionButton>
    </section>
  );
}

export default function SendStep({
  draft,
  environment,
  missing,
  outcome,
  sending,
  onEdit,
  onFix,
  onCheck,
  onSubmit,
  onResolveUnknown,
}: {
  draft: InvoiceDraft;
  environment: FbrEnvironment;
  /** Fields still to complete, in form order. */
  missing: SendProblem[];
  outcome: SendOutcome | null;
  sending: FbrMode | null;
  onEdit: (step: InvoiceStep) => void;
  onFix: (field: string) => void;
  onCheck: () => void;
  onSubmit: () => void;
  onResolveUnknown: (recorded: boolean) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const totals = computeTotals(draft);
  const { customer } = draft;
  const passed = outcome?.kind === "passed";
  const unknown = outcome?.kind === "unknown";
  const busy = sending !== null;
  const number = normalizeRegistrationNumber(customer.number);

  return (
    <div className="space-y-6">
      <div className="divide-y divide-border border-y border-border">
        <Section
          title="Customer"
          onEdit={() => onEdit("customer")}
          disabled={busy || unknown}
        >
          <p className="font-medium break-words">{customer.name || "No name yet"}</p>
          <p className="text-muted-foreground">
            {[
              number,
              customer.registration === "Registered"
                ? "registered"
                : customer.registration && "not registered",
              titleCase(customer.province),
              formatDate(draft.date),
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </Section>
        <Section
          title="Services"
          onEdit={() => onEdit("services")}
          disabled={busy || unknown}
        >
          <ul>
            {draft.lines.map((line) => (
              <li key={line.id} className="flex justify-between gap-4">
                <span className="min-w-0 break-words">
                  {line.description || "No description yet"}
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatMoney(computeLine(line).total)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between gap-4 text-muted-foreground tabular-nums">
            <span>Includes tax</span>
            <span>{formatMoney(totals.salesTax + totals.otherTaxes)}</span>
          </p>
          <p className="flex justify-between gap-4 text-lg font-semibold tabular-nums">
            <span>Invoice total</span>
            <span>Rs {formatMoney(totals.total)}</span>
          </p>
        </Section>
      </div>

      <div aria-live="polite" className="space-y-4">
        {missing.length > 0 && !unknown && (
          <Notice
            tone="warn"
            title={
              missing.length === 1
                ? "One thing to finish first"
                : `${missing.length} things to finish first`
            }
          >
            <Problems problems={missing} onFix={onFix} />
          </Notice>
        )}

        {outcome?.kind === "passed" && (
          <>
            <Notice tone="ok" title="FBR's check passed">
              <p>
                Nothing is recorded yet. Read the invoice once more, especially
                the service, rate and schedule entry, because FBR&apos;s check
                doesn&apos;t confirm those are the right ones.
              </p>
            </Notice>
            {outcome.warnings.length > 0 && (
              <Notice tone="warn" title="Worth a second look">
                <Problems problems={outcome.warnings} onFix={onFix} />
              </Notice>
            )}
          </>
        )}
        {outcome?.kind === "rejected" && (
          <Notice tone="bad" title="FBR didn't accept this invoice">
            <p>Nothing was recorded. Fix this and check again.</p>
            <Problems problems={outcome.problems} onFix={onFix} />
          </Notice>
        )}
        {outcome?.kind === "failed" && (
          <Notice tone="bad" title="The invoice didn't go through">
            <p>{outcome.message}</p>
            <p>Nothing was recorded, so it is safe to try again.</p>
          </Notice>
        )}
        {unknown && (
          <Notice tone="bad" title="Don't send this again yet">
            <p>
              {outcome.message} FBR may already have recorded this invoice.
            </p>
            <p>
              Open IRIS, go to Digital Invoicing, and look for an invoice of Rs{" "}
              {formatMoney(totals.total)}. If it is there, this one is done. If not, you can send it again.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <ActionButton
                tone="secondary"
                compact
                onClick={() => onResolveUnknown(true)}
              >
                It&apos;s in IRIS, start a new invoice
              </ActionButton>
              <ActionButton
                tone="secondary"
                compact
                onClick={() => onResolveUnknown(false)}
              >
                It isn&apos;t there, try again
              </ActionButton>
            </div>
          </Notice>
        )}
      </div>

      {!unknown && (
        <div>
          {passed ? (
            <ActionButton
              onClick={() =>
                environment === "production" ? setConfirming(true) : onSubmit()
              }
              disabled={busy}
              className="w-full sm:w-auto"
            >
              {sending === "submit" ? (
                <LoaderCircle size={17} className="animate-spin" aria-hidden />
              ) : (
                <Send size={17} aria-hidden />
              )}
              {sending === "submit"
                ? "Submitting to FBR"
                : environment === "sandbox"
                  ? "Submit test invoice"
                  : "Submit to FBR"}
            </ActionButton>
          ) : (
            <ActionButton
              onClick={onCheck}
              disabled={busy || missing.length > 0}
              className="w-full sm:w-auto"
            >
              {sending === "validate" ? (
                <LoaderCircle size={17} className="animate-spin" aria-hidden />
              ) : (
                <ShieldCheck size={17} aria-hidden />
              )}
              {sending === "validate" ? "Checking with FBR" : "Check with FBR"}
            </ActionButton>
          )}
          <p className="mt-2.5 text-[13px] text-muted-foreground">
            {sending === "submit"
              ? "Keep this page open until FBR answers. It can take up to 30 seconds."
              : passed
                ? environment === "sandbox"
                  ? "Records it in FBR's sandbox. It is not a real invoice."
                  : "Records a real tax invoice. You can't undo it here."
                : "FBR tests the invoice and records nothing."}
          </p>
        </div>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        className="relative z-50"
      >
        <DialogBackdrop className="fixed inset-0 bg-black/40" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-xl bg-surface p-6 text-foreground shadow-2xl">
            <DialogTitle className="text-lg font-semibold">
              Issue this tax invoice?
            </DialogTitle>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              FBR will record a real invoice of{" "}
              <span className="font-medium text-foreground tabular-nums">
                Rs {formatMoney(totals.total)}
              </span>{" "}
              to{" "}
              <span className="font-medium text-foreground">{customer.name}</span>.
              You can&apos;t undo it from this page.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <ActionButton tone="secondary" onClick={() => setConfirming(false)}>
                Go back
              </ActionButton>
              <ActionButton
                onClick={() => {
                  setConfirming(false);
                  onSubmit();
                }}
              >
                Issue invoice
              </ActionButton>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </div>
  );
}
