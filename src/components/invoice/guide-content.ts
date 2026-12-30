export type FieldGuide = {
  what: string;
  where?: string;
  example?: string;
};

/** Plain-language help shown by the "?" beside each field. */
export const FIELD_GUIDES = {
  date: {
    what: "The day you issue this invoice. It decides which tax rates FBR offers.",
    where: "Use today unless you are recording an earlier sale. FBR rejects future dates.",
  },
  number: {
    what: "The customer's tax number. An NTN identifies a business and has 7 digits. A CNIC is a person's 13-digit identity card number.",
    where: "Ask the customer, or look on their letterhead or an invoice they issued. Leave out the check digit after the dash, or type it and we remove it.",
    example: "1234567 or 35202-1234567-1",
  },
  registration: {
    what: "Whether the customer is registered for sales tax. FBR compares this with its own record and rejects a mismatch.",
    where: "Type the customer's number and FBR fills this in. FBR also answers “not registered” for a number that doesn't exist, so check for typing mistakes.",
  },
  name: {
    what: "The customer's full legal name, as it should appear on their tax record.",
    where: "Copy it from their registration certificate or purchase order.",
    example: "Alpha Developers (Pvt) Ltd",
  },
  province: {
    what: "The province or territory where the customer is based. Islamabad is listed as Capital Territory.",
  },
  address: {
    what: "The customer's business address.",
    example: "Office 4, Blue Area, Islamabad",
  },
  saleType: {
    what: "The law your tax is charged under. Each one has its own list of rates, and one invoice uses one type.",
    where: "FBR's Services rates come from the Islamabad (ICT) law. Services in Punjab, Sindh, Khyber Pakhtunkhwa and Balochistan usually fall under the provincial authority instead. Confirm with your tax adviser if you work outside Islamabad.",
  },
  serviceCode: {
    what: "FBR's code for the kind of work you did. All service codes start with 98.",
    where: "Search by a word such as “construction” or “consultant”, or type the code. Your sales tax registration lists the services you are registered for.",
    example: "9824.0000 for construction services",
  },
  description: {
    what: "What you did, in words the customer will recognise. It is printed on the invoice.",
    where: "Mention the project, stage or month. Two lines with the same service, description and rate are rejected by FBR as duplicates.",
    example: "Site supervision, Block C, December 2026",
  },
  quantity: {
    what: "How many units you are charging for. For a single job, use 1.",
    example: "1, or 2.5",
  },
  unit: {
    what: "What one unit means. FBR has a fixed list and no hours or days, so most services use “Numbers, pieces, units”.",
  },
  unitPrice: {
    what: "The price of one unit in rupees, before tax. We work out the tax and total for you.",
    example: "250,000",
  },
  rate: {
    what: "The tax rate for this service. These are the only rates FBR accepts for the tax type and date you chose.",
    where: "The rate depends on the service and the law it falls under. Your tax adviser can confirm it. FBR's check accepts a wrong rate if it is on the list.",
  },
  schedule: {
    what: "The part of the law that sets this rate. FBR requires it for some rates. ICTO is the Islamabad Capital Territory Ordinance on services.",
    where: "Table I holds the standard rates. Table II holds reduced rates, which come with conditions such as no input tax adjustment.",
  },
  scheduleEntry: {
    what: "The numbered entry in that schedule that names your service.",
    where: "Entries marked “Likely” match your service code. Descriptions come from the Ordinance as amended to June 2022, so confirm the entry with your tax adviser. FBR's check doesn't catch a wrong entry.",
  },
  discount: {
    what: "Money off this line, in rupees. We take it off before working out the tax.",
  },
  furtherTax: {
    what: "An additional tax the law can require on some sales to unregistered customers. Leave empty unless your tax adviser told you to charge it.",
  },
  extraTax: {
    what: "An additional tax on specific items. Leave empty unless it applies to you.",
  },
  federalExcise: {
    what: "Federal excise duty charged separately from the tax above. Leave empty unless it applies to you.",
  },
  withheld: {
    what: "Some registered customers must keep back the sales tax and pay it to the government themselves. The invoice total stays the same, but they pay you less.",
    where: "The customer will tell you if they are a withholding agent.",
  },
} satisfies Record<string, FieldGuide>;

export type FieldGuideKey = keyof typeof FIELD_GUIDES;

export const HOW_IT_WORKS = [
  {
    title: "Say who the customer is",
    text: "Enter their NTN or CNIC and FBR tells you whether they are registered.",
  },
  {
    title: "List the services",
    text: "Pick a service, describe it, and enter the price before tax. Tax and totals are worked out for you.",
  },
  {
    title: "Check with FBR",
    text: "FBR tests the invoice without recording it. Anything wrong links back to the field to fix.",
  },
  {
    title: "Submit",
    text: "FBR records the invoice and returns its number. Print it or save it as a PDF for the customer.",
  },
];

export const COMMON_QUESTIONS = [
  {
    question: "What is the difference between checking and submitting?",
    answer:
      "Checking asks FBR whether the invoice would be accepted and records nothing. Submitting records it and gives it an FBR number.",
  },
  {
    question: "Does passing the check mean the tax is right?",
    answer:
      "No. FBR confirms the format, the arithmetic and that the rate is on its list. It doesn't confirm that you chose the right service, rate or schedule entry.",
  },
  {
    question: "Can I change an invoice after submitting it?",
    answer:
      "Not from this page. Corrections are made in IRIS or with a debit note, so review the invoice before you submit.",
  },
  {
    question: "What if the page never gets an answer?",
    answer:
      "Don't send it again straight away, because FBR may have recorded it. Look for it in IRIS under Digital Invoicing first. This page warns you when that happens.",
  },
  {
    question: "Where are my invoices kept?",
    answer:
      "FBR keeps the official record in IRIS. This page keeps your draft and your last 50 invoices in this browser only, so clear them if you share the computer.",
  },
];

export const GLOSSARY = [
  ["NTN", "National Tax Number: 7 digits, for a business or taxpayer."],
  ["CNIC", "Computerised National Identity Card number: 13 digits, for a person."],
  ["IRIS", "FBR's online portal, where the official record of your invoices lives."],
  ["HS code", "The number that says what was sold. Services start with 98."],
  ["SRO / schedule", "The legal notice or table that sets a particular tax rate."],
  ["ICTO", "The Islamabad Capital Territory (Tax on Services) Ordinance, 2001."],
  ["FED in ST mode", "Federal excise duty collected in the same way as sales tax."],
  ["Sandbox", "FBR's practice system. Nothing sent there counts as a real invoice."],
] as const;
