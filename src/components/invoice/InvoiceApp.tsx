"use client";

import { useCallback, useMemo, useState } from "react";

import type { FbrEnvironment } from "@/lib/fbr/types";
import { createStorage } from "./storage";
import UnlockScreen, { type Session } from "./UnlockScreen";
import Workspace from "./Workspace";

/**
 * Guided sales invoice page. The password is kept in memory only, and the
 * seller's details arrive from the server after it is accepted.
 */
export default function InvoiceApp({
  basePath,
  environment,
}: {
  basePath: string;
  environment: FbrEnvironment;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const storage = useMemo(
    () => createStorage(basePath, environment),
    [basePath, environment]
  );
  const lock = useCallback((reason: string | null) => {
    setSession(null);
    setMessage(reason);
  }, []);

  return session ? (
    <Workspace
      session={session}
      environment={environment}
      basePath={basePath}
      storage={storage}
      onLock={lock}
    />
  ) : (
    <UnlockScreen
      basePath={basePath}
      environment={environment}
      message={message}
      onUnlock={setSession}
    />
  );
}
