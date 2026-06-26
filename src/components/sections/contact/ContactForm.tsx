"use client";

import { useActionState } from "react";
import { submitContact, type ContactFormState } from "@/lib/actions/contact";
import Button from "@/components/ui/Button";

const initialState: ContactFormState = {};

export default function ContactForm() {
  const [state, formAction, pending] = useActionState(submitContact, initialState);

  if (state.success) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-6">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-emerald-600 dark:text-emerald-400"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h3 className="text-xl font-semibold text-foreground mb-2">
          Message Sent!
        </h3>
        <p className="text-muted-foreground max-w-sm">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="space-y-5">
      {/* Name */}
      <div>
        <label
          htmlFor="name"
          className="block text-sm font-medium text-foreground mb-1.5"
        >
          Name
        </label>
        <input
          type="text"
          id="name"
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={state.fields?.name ?? ""}
          className={`w-full px-4 py-2.5 rounded-lg border bg-surface text-foreground placeholder:text-muted-foreground/50 text-sm transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent ${
            state.errors?.name
              ? "border-red-500 dark:border-red-400"
              : "border-border hover:border-border/80"
          }`}
          placeholder="Your name"
        />
        {state.errors?.name && (
          <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
            {state.errors.name[0]}
          </p>
        )}
      </div>

      {/* Email */}
      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-foreground mb-1.5"
        >
          Email
        </label>
        <input
          type="email"
          id="email"
          name="email"
          required
          defaultValue={state.fields?.email ?? ""}
          className={`w-full px-4 py-2.5 rounded-lg border bg-surface text-foreground placeholder:text-muted-foreground/50 text-sm transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent ${
            state.errors?.email
              ? "border-red-500 dark:border-red-400"
              : "border-border hover:border-border/80"
          }`}
          placeholder="you@example.com"
        />
        {state.errors?.email && (
          <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
            {state.errors.email[0]}
          </p>
        )}
      </div>

      {/* Message */}
      <div>
        <label
          htmlFor="message"
          className="block text-sm font-medium text-foreground mb-1.5"
        >
          Message
        </label>
        <textarea
          id="message"
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={5}
          defaultValue={state.fields?.message ?? ""}
          className={`w-full px-4 py-2.5 rounded-lg border bg-surface text-foreground placeholder:text-muted-foreground/50 text-sm transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent resize-y ${
            state.errors?.message
              ? "border-red-500 dark:border-red-400"
              : "border-border hover:border-border/80"
          }`}
          placeholder="Tell me about your project or idea..."
        />
        {state.errors?.message && (
          <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
            {state.errors.message[0]}
          </p>
        )}
      </div>

      {/* General error (non-field) */}
      {state.message && !state.errors && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-600 dark:text-red-400">
          {state.message}
        </div>
      )}

      {/* Submit */}
      <Button type="submit" disabled={pending} size="lg" className="w-full">
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <svg
              className="animate-spin h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Sending...
          </span>
        ) : (
          "Send Message"
        )}
      </Button>
    </form>
  );
}
