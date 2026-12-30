import type { InvoiceDraft, IssuedInvoice } from "@/lib/fbr/invoice-draft";

const HISTORY_LIMIT = 50;

/** Saved before a submission is sent and removed once its result is certain. */
export type PendingSubmission = {
  startedAt: string;
  customer: string;
  total: number;
};

function read<T>(key: string, isValid: (value: T) => boolean): T | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
    return value !== null && isValid(value) ? value : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The page still works without it.
  }
}

/** Sandbox and production are kept apart, so test data never mixes with real. */
export function createStorage(basePath: string, environment: string) {
  const key = (name: string) => `invoice:${basePath}:${environment}:${name}`;

  return {
    loadDraft: () =>
      read<InvoiceDraft>(
        key("draft"),
        (draft) => Array.isArray(draft.lines) && draft.lines.length > 0 && Boolean(draft.customer)
      ),
    saveDraft: (draft: InvoiceDraft | null) => write(key("draft"), draft),

    loadHistory: () =>
      read<IssuedInvoice[]>(key("history"), Array.isArray) ?? [],
    saveHistory: (history: IssuedInvoice[]) =>
      write(key("history"), history.length ? history.slice(0, HISTORY_LIMIT) : null),

    loadPending: () =>
      read<PendingSubmission>(key("pending"), (pending) => Boolean(pending.startedAt)),
    savePending: (pending: PendingSubmission | null) =>
      write(key("pending"), pending),
  };
}

export type InvoiceStorage = ReturnType<typeof createStorage>;
