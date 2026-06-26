"use client";

import { useEffect } from "react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container>
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center py-20">
        <span className="text-8xl font-bold text-red-500/10 select-none">
          500
        </span>
        <h1 className="text-2xl font-bold text-foreground mt-2">
          Something went wrong
        </h1>
        <p className="text-muted-foreground mt-3 max-w-sm text-balance">
          An unexpected error occurred. Please try again.
        </p>
        <div className="flex gap-3 mt-8">
          <Button onClick={reset} variant="primary" size="lg">
            Try Again
          </Button>
          <Button href="/" variant="secondary" size="lg">
            Go Home
          </Button>
        </div>
      </div>
    </Container>
  );
}
