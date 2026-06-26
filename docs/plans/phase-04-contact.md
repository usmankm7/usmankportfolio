# Phase 4: Contact Section

## Pre-requisites
- Phase 1 complete: Database (Neon + Drizzle) is set up, `db` singleton works, all UI primitives (Button, Card, Container, Section) exist
- Phase 2 complete: SocialLinks component exists
- Phase 3 not required (projects section is independent of contact)
- Placeholder `app/contact/page.tsx` exists (will be rewritten)

## Goal

**Deliver a complete, end-to-end contact feature** — database schema for contact messages, a Server Action for form submission with validation, a progressively enhanced contact form, and the contact page. Everything from the database table through to the user-facing form with validation feedback.

When this phase ships, visitors can fill out and submit the contact form at `/contact`. Submissions are validated server-side (Zod), persisted to the database (Drizzle), and the user sees success or error feedback. The form works with JavaScript disabled (progressive enhancement).

## Vertical Slice: What Gets Built

```
DATA LAYER
  ├── src/db/schema/contact-messages.ts  (new table — Drizzle schema)
  └── src/db/schema/index.ts             (add re-export)
       │
       ▼
SERVER ACTION (API boundary)
  └── src/lib/actions/contact.ts         (submitContact — Zod validation + DB insert)
       │
       ▼
CLIENT FORM
  └── src/components/sections/contact/ContactForm.tsx  (useActionState + progressive enhancement)
       │
       ▼
PAGE SECTIONS
  ├── src/components/sections/contact/ContactInfo.tsx  (email, social links sidebar)
  └── app/contact/page.tsx                              (assemble form + info)
```

## Files to Create/Modify

### Step 1: Database Schema

#### 1.1 `src/db/schema/contact-messages.ts` (NEW)
```typescript
import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  message: text("message").notNull(),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
```

#### 1.2 `src/db/schema/index.ts` (MODIFY)
Add: `export { contactMessages } from "./contact-messages";`

#### 1.3 Run migration
```bash
npx drizzle-kit generate && npx drizzle-kit migrate
```

### Step 2: Server Action

#### 2.1 Install Zod
```bash
npm install zod
```

#### 2.2 `src/lib/actions/contact.ts` (NEW)
```typescript
"use server";

import { z } from "zod";
import { db } from "@/db";
import { contactMessages } from "@/db/schema/contact-messages";

const contactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export type ContactFormState = {
  success?: boolean;
  message?: string;
  errors?: {
    name?: string[];
    email?: string[];
    message?: string[];
  };
  fields?: {
    name: string;
    email: string;
    message: string;
  };
};

export async function submitContact(
  prevState: ContactFormState,
  formData: FormData
): Promise<ContactFormState> {
  const data = {
    name: formData.get("name") as string,
    email: formData.get("email") as string,
    message: formData.get("message") as string,
  };

  const result = contactSchema.safeParse(data);

  if (!result.success) {
    return {
      errors: result.error.flatten().fieldErrors,
      message: "Please fix the errors below.",
      fields: data,
    };
  }

  try {
    await db.insert(contactMessages).values(result.data);
    return { success: true, message: "Thanks for reaching out! I'll get back to you soon." };
  } catch {
    return {
      message: "Something went wrong. Please try again later.",
      fields: data,
    };
  }
}
```

### Step 3: Client Form Component

#### 3.1 `src/components/sections/contact/ContactForm.tsx` (NEW)
Client Component (`"use client"`):
- Uses `useActionState` from React 19 with `submitContact` and initial state `{}`
- Three fields: name (text), email (email), message (textarea)
- Each field shows its error message below it (from `state.errors?.fieldName`)
- Submit button: `<Button type="submit" disabled={pending}>`
- Button text: "Sending..." when pending, "Send Message" otherwise
- Success state: if `state.success`, render a success message instead of the form
- Error state (non-field): if `state.message` and no `state.errors`, show a general error message
- Preserves field values on validation error via `state.fields` (populated back into inputs)
- All inputs have proper `id`, `name`, and associated `<label>` for accessibility
- `required` attributes on form elements for progressive enhancement (works without JS)
- Styled with Tailwind: input/textarea have border, rounded, focus ring, dark mode variants

### Step 4: Contact Info Component

#### 4.1 `src/components/sections/contact/ContactInfo.tsx` (NEW)
Server Component:
- Email address (from `siteConfig`) with a mail icon
- `<SocialLinks />` component (already built in Phase 2)
- Optional: short text like "I typically respond within 24 hours."
- Styled as a sidebar card/panel

### Step 5: Page Assembly

#### 5.1 `app/contact/page.tsx` (REWRITE)
Replace placeholder. Server Component:
```tsx
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import ContactForm from "@/components/sections/contact/ContactForm";
import ContactInfo from "@/components/sections/contact/ContactInfo";

export const metadata = {
  title: "Contact | Usman Khan",
  description: "Get in touch with Usman Khan. Send a message or connect on social media.",
};

export default function ContactPage() {
  return (
    <Container>
      <Section>
        <h1 className="text-4xl font-bold">Get In Touch</h1>
        <p className="text-lg text-foreground/70 mt-2">
          Have a question or want to work together? Send me a message.
        </p>
      </Section>
      <Section>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2">
            <ContactForm />
          </div>
          <div className="md:col-span-1">
            <ContactInfo />
          </div>
        </div>
      </Section>
    </Container>
  );
}
```

## Verification

1. Run migration: `npm run db:generate && npm run db:migrate` — `contact_messages` table created
2. `npm run dev` — site starts without errors
3. Visit `/contact` — form renders with all three fields, ContactInfo sidebar with social links
4. Submit empty form → client-side `required` prevents submission (without JS, server returns validation errors)
5. Submit with invalid email → "Please enter a valid email address" error shown
6. Submit with short message → "Message must be at least 10 characters" error shown
7. Submit with valid data → success message shown, form replaced with confirmation
8. Check database: `SELECT * FROM contact_messages` — new row exists with correct data
9. Disable JavaScript in browser → form still submits and shows server-rendered success/error
10. Dark mode: form inputs, error messages, success message all readable in dark mode
11. Mobile: form stacks full-width, ContactInfo moves below form
12. `npm run build` — builds successfully
13. `npm run lint` — zero errors
