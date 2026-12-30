import { SECOND_COMPANY } from "@/lib/fbr/company";
import { createFbrHandlers } from "@/lib/fbr/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const { GET, POST } = createFbrHandlers(SECOND_COMPANY);
