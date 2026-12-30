import type { FbrInvoice, FbrMode, FbrProxyResponse, InvoiceOptions, InvoiceSchedule, RegistrationLookupResponse } from "@/lib/fbr/types";

export class LookupError extends Error {
  constructor(
    message: string,
    readonly locked: boolean
  ) {
    super(message);
  }
}

export function createApi(basePath: string, accessKey: string) {
  const headers = { Accept: "application/json", "x-fbr-test-key": accessKey };

  async function lookup<T>(params: Record<string, string>): Promise<T> {
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(`${basePath}/api?${new URLSearchParams(params)}`, {
        headers,
      });
      body = await response.json();
    } catch {
      throw new LookupError(
        "Couldn't reach the server. Check your internet connection and try again.",
        false
      );
    }
    if (!response.ok) {
      const { error } = body as { error?: string };
      throw new LookupError(
        response.status === 401
          ? "That password isn't right."
          : (error ?? "Something went wrong. Try again."),
        response.status === 401
      );
    }
    return body as T;
  }

  return {
    loadOptions: (date: string) =>
      lookup<InvoiceOptions>({ action: "invoice-options", date }),

    loadSchedules: async (rateId: number, date: string) =>
      (
        await lookup<{ schedules: InvoiceSchedule[] }>({
          action: "schedules",
          rateId: String(rateId),
          date,
        })
      ).schedules,

    lookupCustomer: (ntn: string) =>
      lookup<RegistrationLookupResponse>({ action: "registration-type", ntn }),

    /** Null when no readable answer came back. Never retries. */
    send: async (
      mode: FbrMode,
      invoice: FbrInvoice
    ): Promise<FbrProxyResponse | null> => {
      try {
        const response = await fetch(`${basePath}/api?mode=${mode}`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(invoice),
        });
        return (await response.json()) as FbrProxyResponse;
      } catch {
        return null;
      }
    },
  };
}

export type InvoiceApi = ReturnType<typeof createApi>;
