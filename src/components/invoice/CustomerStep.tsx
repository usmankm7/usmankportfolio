"use client";

import { Check, LoaderCircle } from "lucide-react";

import {
  isRegistrationNumber,
  normalizeRegistrationNumber,
  type InvoiceDraft,
} from "@/lib/fbr/invoice-draft";
import { titleCase } from "./InvoicePaper";
import { ActionButton, Field, Select, TextArea, TextInput } from "./fields";

export type CustomerLookup = {
  number: string;
  status: "loading" | "done" | "error";
  registration?: "Registered" | "Unregistered";
};

export type EditDraft = (change: (draft: InvoiceDraft) => InvoiceDraft) => void;

export default function CustomerStep({
  draft,
  today,
  provinces,
  recentCustomers,
  lookup,
  onEdit,
  onNumber,
  onRetryLookup,
  onDateSettled,
}: {
  draft: InvoiceDraft;
  today: string;
  provinces: string[];
  recentCustomers: InvoiceDraft["customer"][];
  lookup: CustomerLookup | null;
  onEdit: EditDraft;
  onNumber: (number: string) => void;
  onRetryLookup: () => void;
  onDateSettled: () => void;
}) {
  const { customer } = draft;
  const number = normalizeRegistrationNumber(customer.number);
  const current = lookup?.number === number ? lookup : null;
  const setByFbr = current?.status === "done";

  const set = (change: Partial<InvoiceDraft["customer"]>) =>
    onEdit((old) => ({ ...old, customer: { ...old.customer, ...change } }));

  return (
    <div className="space-y-6">
      {recentCustomers.length > 0 && !customer.name && !customer.number && (
        <div>
          <p className="text-sm font-medium">Recent customers</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {recentCustomers.map((recent) => (
              <ActionButton
                key={`${recent.number}${recent.name}`}
                tone="secondary"
                compact
                className="max-w-full"
                onClick={() => {
                  onEdit((old) => ({ ...old, customer: recent }));
                  onNumber(recent.number);
                }}
              >
                <span className="truncate">{recent.name}</span>
              </ActionButton>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <Field
          path="customer.number"
          label="Customer's NTN or CNIC"
          guide="number"
          optional={customer.registration === "Unregistered"}
          hint={
            current?.status === "loading" ? (
              <span className="flex items-center gap-1.5">
                <LoaderCircle size={14} className="animate-spin" aria-hidden />
                Asking FBR about this number
              </span>
            ) : current?.status === "error" ? (
              <span>
                FBR didn&apos;t answer.{" "}
                <button
                  type="button"
                  onClick={onRetryLookup}
                  className="font-medium text-accent underline underline-offset-2"
                >
                  Try again
                </button>{" "}
                or choose below.
              </span>
            ) : setByFbr ? (
              <span className="flex gap-1.5">
                <Check size={14} className="mt-0.5 shrink-0 text-(--ok)" aria-hidden />
                {current.registration === "Registered"
                  ? "FBR has this customer as registered."
                  : "FBR has no sales tax registration for this number. Check it for typing mistakes."}
              </span>
            ) : number && isRegistrationNumber(number) ? null : (
              "7 or 13 digits. No number? Choose “Not registered”."
            )
          }
        >
          <TextInput
            path="customer.number"
            inputMode="numeric"
            value={customer.number}
            onValue={onNumber}
          />
        </Field>

        <Field path="date" label="Invoice date" guide="date">
          <TextInput
            path="date"
            type="date"
            max={today}
            value={draft.date}
            onValue={(date) => onEdit((old) => ({ ...old, date }))}
            onBlur={onDateSettled}
          />
        </Field>
      </div>

      <Field
        path="customer.registration"
        label="Sales tax registration"
        guide="registration"
        group
        hint={setByFbr ? "Set from FBR's record." : undefined}
      >
        <div className="grid grid-cols-2 gap-2">
          {(["Registered", "Unregistered"] as const).map((value) => (
            <label
              key={value}
              className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-3 text-[15px] has-focus-visible:ring-3 has-focus-visible:ring-accent/25 ${
                customer.registration === value
                  ? "border-accent bg-accent/8 font-medium"
                  : "border-(--control) bg-surface"
              } ${setByFbr ? "opacity-80" : "cursor-pointer hover:border-accent"}`}
            >
              <input
                type="radio"
                name="registration"
                value={value}
                checked={customer.registration === value}
                disabled={setByFbr || current?.status === "loading"}
                onChange={() => set({ registration: value })}
                className="size-4 accent-(--accent)"
              />
              {value === "Registered" ? "Registered" : "Not registered"}
            </label>
          ))}
        </div>
      </Field>

      <Field path="customer.name" label="Customer's name" guide="name">
        <TextInput
          path="customer.name"
          value={customer.name}
          onValue={(name) => set({ name })}
        />
      </Field>

      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field path="customer.province" label="Province" guide="province">
          <Select
            path="customer.province"
            value={customer.province}
            onValue={(province) => set({ province })}
          >
            <option value="" disabled>
              Choose one
            </option>
            {provinces.map((province) => (
              <option key={province} value={province}>
                {titleCase(province)}
              </option>
            ))}
          </Select>
        </Field>
        <Field path="customer.address" label="Address" guide="address">
          <TextArea
            path="customer.address"
            value={customer.address}
            onValue={(address) => set({ address })}
          />
        </Field>
      </div>
    </div>
  );
}
