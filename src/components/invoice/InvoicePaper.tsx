import { QRCodeSVG } from "qrcode.react";

import type { FbrSeller } from "@/lib/fbr/company";
import {
  computeLine,
  computeTotals,
  formatMoney,
  normalizeRegistrationNumber,
  parseAmount,
  type InvoiceDraft,
} from "@/lib/fbr/invoice-draft";
import type { FbrEnvironment } from "@/lib/fbr/types";

const WAVES = Array.from({ length: 16 }, (_, wave) => {
  const phase = (wave / 16) * Math.PI;
  let path = "";
  for (let x = 0; x <= 600; x += 3) {
    const angle = (x / 600) * Math.PI * 6;
    const y =
      24 + Math.sin(angle + phase) * 13 * Math.cos(angle / 3 + phase * 2) +
      Math.sin(angle * 2 - phase) * 6;
    path += `${x ? "L" : "M"}${x} ${y.toFixed(1)}`;
  }
  return path;
});

/** Engraved line pattern, as printed on revenue stamps and banknotes. */
export function EngravedBand({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 48"
      preserveAspectRatio="none"
      aria-hidden
      className={className}
      fill="none"
      stroke="var(--engrave, var(--accent))"
      strokeWidth="0.6"
    >
      {WAVES.map((path) => (
        <path key={path} d={path} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

export function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? "Date"
    : parsed.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
}

/** FBR's province names are in capitals: "CAPITAL TERRITORY". */
export function titleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b(?!and\b)[a-z]/g, (letter) => letter.toUpperCase());
}

function Party({
  title,
  name,
  number,
  address,
  province,
  note,
}: {
  title: string;
  name: string;
  number: string;
  address: string;
  province: string;
  note?: string;
}) {
  const place = [address.trim(), titleCase(province)].filter(Boolean).join(", ");
  return (
    <div className="min-w-0">
      <p className="text-[0.86em] text-(--ink-soft)">{title}</p>
      <p className={`font-semibold break-words ${name ? "" : "text-(--rule)"}`}>
        {name || "Name"}
      </p>
      <p className={`break-words ${place ? "" : "text-(--rule)"}`}>
        {place || "Address"}
      </p>
      <p className="text-(--ink-soft)">
        {number && (
          <>
            {number.length === 13 ? "CNIC" : "NTN"}{" "}
            <span className="tabular-nums">{number}</span>
          </>
        )}
        {number && note && ", "}
        {note}
      </p>
    </div>
  );
}

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-4 py-[0.3em] ${
        strong
          ? "mt-[0.3em] border-t-2 border-(--ink) pt-[0.6em] text-[1.18em] font-semibold"
          : ""
      }`}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export type InvoicePaperProps = {
  draft: InvoiceDraft;
  seller: FbrSeller | null;
  environment: FbrEnvironment;
  issued?: { invoiceNumber: string; issuedAt: string };
  /** Stamp animation, only right after FBR accepts the invoice. */
  animate?: boolean;
  className?: string;
};

export default function InvoicePaper({
  draft,
  seller,
  environment,
  issued,
  animate = false,
  className = "",
}: InvoicePaperProps) {
  const totals = computeTotals(draft);
  const { customer } = draft;
  const isSandbox = environment === "sandbox";
  const registration = {
    "": "",
    Registered: "registered for sales tax",
    Unregistered: "not registered for sales tax",
  }[customer.registration];
  const taxPeriod = formatDate(draft.date).split(" ").slice(1).join(" ");

  return (
    <article
      aria-label="Invoice"
      className={`invoice-paper overflow-hidden rounded-sm border border-(--rule) text-[12px] leading-[1.5] shadow-[0_1px_2px_rgb(16_33_28/0.08),0_12px_32px_-12px_rgb(16_33_28/0.25)] ${className}`}
    >
      <EngravedBand className="h-9 w-full border-b border-(--rule) opacity-70" />
      {isSandbox && (
        <p className="bg-[#fdf1d8] px-[2em] py-[0.4em] text-[0.92em] font-medium text-[#6e4405]">
          Test invoice from FBR&apos;s sandbox. Not valid for tax.
        </p>
      )}

      <div className="space-y-[1.6em] p-[2em]">
        <header className="flex items-start justify-between gap-4">
          <h2 className="invoice-display text-[1.75em] leading-tight font-bold">
            Sales tax invoice
          </h2>
          <dl className="shrink-0 text-right">
            <div>
              <dt className="sr-only">Invoice date</dt>
              <dd className="font-medium">{formatDate(draft.date)}</dd>
            </div>
            <div className="text-(--ink-soft)">
              <dt className="inline">Tax period </dt>
              <dd className="inline">{taxPeriod}</dd>
            </div>
          </dl>
        </header>

        <div className="grid grid-cols-2 gap-[2em]">
          <Party
            title="From"
            name={seller?.sellerBusinessName ?? ""}
            number={seller?.sellerNTNCNIC ?? ""}
            address={seller?.sellerAddress ?? ""}
            province={seller?.sellerProvince ?? ""}
          />
          <Party
            title="To"
            name={customer.name.trim()}
            number={normalizeRegistrationNumber(customer.number)}
            address={customer.address}
            province={customer.province}
            note={registration}
          />
        </div>

        {/* On phones each service's text gets its own row above its amounts. */}
        <table className="w-full border-collapse max-sm:block">
          <thead className="max-sm:block">
            <tr className="border-y border-(--ink) text-left align-bottom text-[0.92em] max-sm:grid max-sm:grid-cols-[2.5em_1fr_1fr_1fr]">
              <th className="py-[0.5em] pr-2 font-medium max-sm:col-span-full max-sm:pb-0">Service</th>
              <th className="py-[0.5em] pr-2 text-right font-medium max-sm:text-left">Qty</th>
              <th className="py-[0.5em] pr-2 text-right font-medium">
                Before tax
              </th>
              <th className="py-[0.5em] pr-2 text-right font-medium">
                Sales tax
              </th>
              <th className="py-[0.5em] text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {draft.lines.map((line) => {
              const amounts = computeLine(line);
              const notes = [
                line.serviceCode && `HS ${line.serviceCode}`,
                line.unit,
                line.schedule &&
                  `${line.schedule}${line.scheduleEntry ? `, no. ${line.scheduleEntry}` : ""}`,
                parseAmount(line.discount) &&
                  `discount ${formatMoney(parseAmount(line.discount) ?? 0)}`,
                parseAmount(line.furtherTax) &&
                  `further tax ${formatMoney(parseAmount(line.furtherTax) ?? 0)}`,
                parseAmount(line.extraTax) &&
                  `extra tax ${formatMoney(parseAmount(line.extraTax) ?? 0)}`,
                parseAmount(line.federalExcise) &&
                  `federal excise ${formatMoney(parseAmount(line.federalExcise) ?? 0)}`,
              ].filter(Boolean);
              return (
                <tr
                  key={line.id}
                  className="break-inside-avoid border-b border-(--rule) align-top tabular-nums max-sm:grid max-sm:grid-cols-[2.5em_1fr_1fr_1fr]"
                >
                  <td className="py-[0.7em] pr-2 max-sm:col-span-full max-sm:pb-0">
                    <span
                      className={`block font-medium break-words ${
                        line.description.trim() ? "" : "text-(--rule)"
                      }`}
                    >
                      {line.description.trim() || "Description"}
                    </span>
                    <span className="block text-[0.86em] text-(--ink-soft)">
                      {notes.join(" · ")}
                    </span>
                  </td>
                  <td className="py-[0.7em] pr-2 text-right max-sm:text-left">
                    {parseAmount(line.quantity) ?? 0}
                  </td>
                  <td className="py-[0.7em] pr-2 text-right">
                    {formatMoney(amounts.value)}
                  </td>
                  <td className="py-[0.7em] pr-2 text-right">
                    {formatMoney(amounts.salesTax)}
                    <span className="block text-[0.86em] text-(--ink-soft)">
                      {line.rate?.description}
                    </span>
                  </td>
                  <td className="py-[0.7em] text-right">
                    {formatMoney(amounts.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="grid break-inside-avoid grid-cols-[auto_minmax(0,1fr)] items-start gap-[2em]">
          {issued ? (
            <div className="relative">
              <QRCodeSVG
                value={issued.invoiceNumber}
                level="M"
                minVersion={2}
                boostLevel={false}
                marginSize={0}
                title={`QR code for FBR invoice ${issued.invoiceNumber}`}
                style={{ width: "1in", height: "1in" }}
              />
            </div>
          ) : (
            <div className="flex size-[1in] items-center justify-center rounded-sm border border-dashed border-(--ink-soft)/50 p-2 text-center text-[0.86em] leading-snug text-(--ink-soft)">
              FBR QR code goes here
            </div>
          )}

          <dl>
            {totals.discount > 0 && (
              <TotalRow label="Discount given" value={formatMoney(totals.discount)} />
            )}
            <TotalRow label="Before tax" value={formatMoney(totals.value)} />
            <TotalRow label="Sales tax" value={formatMoney(totals.salesTax)} />
            {totals.otherTaxes > 0 && (
              <TotalRow label="Other taxes" value={formatMoney(totals.otherTaxes)} />
            )}
            <TotalRow
              label="Invoice total"
              value={`Rs ${formatMoney(totals.total)}`}
              strong
            />
            {totals.withheld > 0 && (
              <>
                <TotalRow
                  label="Sales tax withheld by customer"
                  value={`−${formatMoney(totals.withheld)}`}
                />
                <TotalRow
                  label="Customer pays"
                  value={`Rs ${formatMoney(totals.payable)}`}
                />
              </>
            )}
          </dl>
        </div>

        <footer className="flex min-h-[4.6em] items-center justify-between gap-4 border-t border-(--rule) pt-[1.2em]">
          <div className="min-w-0">
            <p className="text-[0.86em] text-(--ink-soft)">FBR invoice number</p>
            <p
              className={
                issued
                  ? "font-mono text-[1.05em] font-medium break-all"
                  : "text-(--ink-soft)"
              }
            >
              {issued?.invoiceNumber ?? "Not issued yet"}
            </p>
            {issued?.issuedAt && (
              <p className="text-[0.86em] text-(--ink-soft) tabular-nums">
                Recorded {issued.issuedAt}
              </p>
            )}
          </div>
          {issued && (
            <div
              className={`shrink-0 rounded-md border-[2.5px] border-(--stamp) px-[1em] py-[0.4em] text-center text-(--stamp) opacity-90 ${
                animate ? "stamp-press" : "rotate-[-8deg]"
              }`}
            >
              <p className="invoice-display text-[1.15em] leading-tight font-bold">
                Accepted
              </p>
              <p className="text-[0.86em] leading-tight font-medium">
                {isSandbox ? "FBR sandbox" : "by FBR"}
              </p>
            </div>
          )}
        </footer>
      </div>
    </article>
  );
}
