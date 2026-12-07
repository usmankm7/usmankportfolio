import type { Metadata } from "next";
import { notFound } from "next/navigation";

import FbrTestClient from "@/components/fbr/FbrTestClient";
import Badge from "@/components/ui/Badge";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import { createSampleInvoice } from "@/lib/fbr/sandbox";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FBR Sandbox Test",
  description:
    "Standalone test console for Pakistan's FBR Digital Invoicing sandbox.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function FbrTestPage() {
  if (!isFbrTestEnabled()) {
    notFound();
  }

  return (
    <Container>
      <Section className="pt-12 pb-8 md:pt-16 md:pb-10">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px] tracking-wider">
              SANDBOX
            </Badge>
            <Badge variant="primary">FBR Digital Invoicing</Badge>
          </div>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
            FBR sandbox test console
          </h1>
          <p className="mt-3 text-lg text-muted-foreground">
            Standalone harness for Pakistan&apos;s FBR Digital Invoicing
            sandbox. Edit the sale-invoice JSON and send it through the
            server-side proxy at{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">
              /fbr-test/api
            </code>
            . The bearer token never reaches the browser.
          </p>
        </div>
      </Section>

      <Section className="pt-0">
        <FbrTestClient
          initialInvoiceJson={JSON.stringify(createSampleInvoice(), null, 2)}
        />
      </Section>
    </Container>
  );
}
