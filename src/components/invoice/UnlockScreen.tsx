"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";

import { createDraft } from "@/lib/fbr/invoice-draft";
import { formatKarachiDate } from "@/lib/fbr/sandbox";
import type { FbrEnvironment, InvoiceOptions } from "@/lib/fbr/types";
import { createApi, LookupError, type InvoiceApi } from "./api";
import { ActionButton } from "./fields";
import { HOW_IT_WORKS } from "./guide-content";
import InvoicePaper from "./InvoicePaper";

export type Session = {
  api: InvoiceApi;
  options: InvoiceOptions;
  date: string;
};

export default function UnlockScreen({
  basePath,
  environment,
  message,
  onUnlock,
}: {
  basePath: string;
  environment: FbrEnvironment;
  message: string | null;
  onUnlock: (session: Session) => void;
}) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(message);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!password.trim()) {
      setError("Enter the page password.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const api = createApi(basePath, password.trim());
      const date = formatKarachiDate();
      onUnlock({ api, date, options: await api.loadOptions(date) });
    } catch (failure) {
      setError(
        failure instanceof LookupError
          ? failure.message
          : "Something went wrong. Try again."
      );
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-20">
      <div className="max-w-lg">
        <h1 className="invoice-display text-4xl leading-[1.08] font-bold text-balance sm:text-5xl">
          Send a sales invoice to FBR
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          Fill in the invoice, let FBR check it, and get back its official
          number and QR code.
        </p>

        <form onSubmit={unlock} className="mt-8" noValidate>
          <label htmlFor="page-password" className="text-sm font-medium">
            Page password
          </label>
          <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                id="page-password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby="page-password-note"
                className={`h-12 w-full rounded-lg border bg-surface pr-12 pl-3.5 outline-none focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent/20 ${
                  error ? "border-(--bad)" : "border-(--control)"
                }`}
              />
              <button
                type="button"
                onClick={() => setVisible((shown) => !shown)}
                aria-label={visible ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 px-3.5 text-muted-foreground hover:text-foreground"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <ActionButton type="submit" disabled={loading} className="h-12">
              {loading && (
                <LoaderCircle size={17} className="animate-spin" aria-hidden />
              )}
              {loading ? "Loading FBR's lists" : "Open invoices"}
            </ActionButton>
          </div>
          <p
            id="page-password-note"
            aria-live="polite"
            className={`mt-2 text-sm ${error ? "text-(--bad)" : "text-muted-foreground"}`}
          >
            {error ??
              (environment === "sandbox"
                ? "This page uses FBR's sandbox, so nothing you send is a real invoice."
                : "This page issues real tax invoices.")}
          </p>
        </form>

        <ol className="mt-12 space-y-4">
          {HOW_IT_WORKS.map((step, index) => (
            <li key={step.title} className="flex gap-4">
              <span className="invoice-display w-5 shrink-0 text-lg leading-6 font-bold text-accent">
                {index + 1}
              </span>
              <div>
                <p className="font-medium">{step.title}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div aria-hidden className="hidden rotate-1 lg:block">
        <InvoicePaper
          draft={createDraft("", "")}
          seller={null}
          environment={environment}
        />
      </div>
    </div>
  );
}
