"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { ActionButton } from "./fields";
import { COMMON_QUESTIONS, GLOSSARY, HOW_IT_WORKS } from "./guide-content";
import { formatMoney, computeTotals, type IssuedInvoice } from "@/lib/fbr/invoice-draft";

export function Drawer({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50 print:hidden">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-black/40 transition-opacity duration-200 data-closed:opacity-0"
      />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel
          transition
          className="flex h-full w-full max-w-md flex-col bg-surface text-foreground shadow-2xl transition duration-200 ease-out data-closed:translate-x-full"
        >
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 cursor-pointer rounded-lg p-2 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

export function GuideDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Drawer title="Guide" open={open} onClose={onClose}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        For help with one field, press the question mark beside its name.
      </p>

      <h3 className="mt-7 font-semibold">How it works</h3>
      <ol className="mt-3 space-y-3">
        {HOW_IT_WORKS.map((step, index) => (
          <li key={step.title} className="flex gap-3 text-sm leading-relaxed">
            <span className="w-4 shrink-0 font-semibold text-accent">
              {index + 1}
            </span>
            <span>
              <span className="font-medium">{step.title}.</span>{" "}
              <span className="text-muted-foreground">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <h3 className="mt-8 font-semibold">Common questions</h3>
      <div className="mt-2 divide-y divide-border">
        {COMMON_QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="py-3 text-sm">
            <summary className="cursor-pointer font-medium">{question}</summary>
            <p className="mt-2 leading-relaxed text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>

      <h3 className="mt-8 font-semibold">Words you&apos;ll see</h3>
      <dl className="mt-3 space-y-3 text-sm leading-relaxed">
        {GLOSSARY.map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-medium">{term}</dt>
            <dd className="text-muted-foreground">{meaning}</dd>
          </div>
        ))}
      </dl>
    </Drawer>
  );
}

export function HistoryDrawer({
  open,
  history,
  onClose,
  onSelect,
  onClear,
}: {
  open: boolean;
  history: IssuedInvoice[];
  onClose: () => void;
  onSelect: (invoice: IssuedInvoice) => void;
  onClear: () => void;
}) {
  return (
    <Drawer title="Sent invoices" open={open} onClose={onClose}>
      {history.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Invoices you submit from this browser are listed here. The full record
          is in IRIS.
        </p>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Kept in this browser only. The official record is in IRIS.
          </p>
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {history.map((invoice) => (
              <li key={invoice.invoiceNumber}>
                <button
                  type="button"
                  onClick={() => onSelect(invoice)}
                  className="w-full cursor-pointer py-3.5 text-left hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="flex justify-between gap-4 font-medium">
                    <span className="truncate">{invoice.draft.customer.name}</span>
                    <span className="shrink-0 tabular-nums">
                      Rs {formatMoney(computeTotals(invoice.draft).total)}
                    </span>
                  </span>
                  <span className="mt-0.5 block font-mono text-xs break-all text-muted-foreground">
                    {invoice.invoiceNumber}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {invoice.issuedAt || invoice.draft.date}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <ActionButton tone="quiet" compact onClick={onClear} className="mt-4 -ml-3">
            Clear this list
          </ActionButton>
        </>
      )}
    </Drawer>
  );
}
