import { notFound } from "next/navigation";

import FbrTestClient from "@/components/fbr/FbrTestClient";
import Badge from "@/components/ui/Badge";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import {
  BLANK_SELLER,
  getCompanyEnv,
  type FbrCompany,
} from "@/lib/fbr/company";
import {
  getFbrEnvironment,
  isAccessKeyRequired,
} from "@/lib/fbr/config";
import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import { createSampleInvoice } from "@/lib/fbr/sandbox";

/** Test console page for one company. */
export default function FbrTestConsole({ company }: { company: FbrCompany }) {
  if (!isFbrTestEnabled()) {
    notFound();
  }

  const env = getCompanyEnv(company);
  const environment = getFbrEnvironment(env);
  const accessKeyRequired = isAccessKeyRequired(env);
  const seller = company.sellerFromSettings ? BLANK_SELLER : undefined;
  const isProduction = environment === "production";
  const sampleInvoice = createSampleInvoice({
    environment,
    scenarioId: "SN018",
    seller,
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
            <Badge variant="outline">{company.label}</Badge>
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
              {company.basePath}/api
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
          basePath={company.basePath}
          variablePrefix={company.variablePrefix}
          sampleSeller={seller}
        />
      </Section>
    </Container>
  );
}
