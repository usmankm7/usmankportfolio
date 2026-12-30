import type { Metadata } from "next";

import FbrTestConsole from "@/components/fbr/FbrTestConsole";
import { SECOND_COMPANY } from "@/lib/fbr/company";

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

export default function FbrConsolePage() {
  return <FbrTestConsole company={SECOND_COMPANY} />;
}
