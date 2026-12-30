import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { notFound } from "next/navigation";

import InvoiceApp from "@/components/invoice/InvoiceApp";
import { getCompanyEnv, SECOND_COMPANY } from "@/lib/fbr/company";
import { getFbrEnvironment } from "@/lib/fbr/config";
import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import "./invoice.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FBR sales invoices",
  description: "Create a sales invoice and submit it to FBR.",
  robots: {
    index: false,
    follow: false,
  },
};

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
});

export default function InvoicePage() {
  if (!isFbrTestEnabled()) {
    notFound();
  }

  return (
    <div className={`invoice-app ${archivo.variable}`}>
      <InvoiceApp
        basePath={SECOND_COMPANY.basePath}
        environment={getFbrEnvironment(getCompanyEnv(SECOND_COMPANY))}
      />
    </div>
  );
}
