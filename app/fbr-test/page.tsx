import type { Metadata } from "next";
import { notFound } from "next/navigation";

import FbrTestClient from "@/components/fbr/FbrTestClient";
import Badge from "@/components/ui/Badge";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import {
  getFbrEnvironment,
  isAccessKeyRequired,
} from "@/lib/fbr/config";
import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import { createSampleInvoice } from "@/lib/fbr/sandbox";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FBR Digital Invoicing Test Console",
  description:
    "Standalone test console for Pakistan's FBR Digital Invoicing API.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function FbrTestPage() {
  if (!isFbrTestEnabled()) {
    notFound();
  }

  const environment = getFbrEnvironment();
  const accessKeyRequired = isAccessKeyRequired();
  const isProduction = environment === "production";
  const sampleInvoice = createSampleInvoice({
    environment,
    scenarioId: "SN018",
  });

  return (
    <Container>
      <Section className="pt-12 pb-8 md:pt-16 md:pb-10">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={`font-mono text-[10px] tracking-wider ${
                isProduction
                  ? "border-amber-500/40 text-amber-600 dark:text-amber-400"
                  : ""
              }`}
            >
              {environment.toUpperCase()}
            </Badge>
            <Badge variant="primary">FBR Digital Invoicing</Badge>
          </div>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
            {isProduction
              ? "FBR production test console"
              : "FBR sandbox test console"}
          </h1>
          <p className="mt-3 text-lg text-muted-foreground">
            {isProduction
              ? "Standalone harness for FBR Digital Invoicing production submissions. Production payloads omit scenarioId and require a separate server-side production token."
              : "Standalone harness for Pakistan's FBR Digital Invoicing sandbox."}{" "}
            Edit the sale-invoice JSON and send it through the server-side proxy
            at{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">
              /fbr-test/api
            </code>
            . The bearer token never reaches the browser.
          </p>
        </div>
      </Section>

      <Section className="pt-0">
        <FbrTestClient
          initialInvoiceJson={JSON.stringify(sampleInvoice, null, 2)}
          environment={environment}
          accessKeyRequired={accessKeyRequired}
        />
      </Section>
    </Container>
  );
}
