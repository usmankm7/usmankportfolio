"use server";

import { z } from "zod";
import { db } from "@/db";
import { contactMessages } from "@/db/schema/contact-messages";

const contactSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be under 100 characters"),
  email: z.string().email("Please enter a valid email address"),
  message: z
    .string()
    .min(10, "Message must be at least 10 characters")
    .max(5000, "Message must be under 5,000 characters"),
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
    name: (formData.get("name") as string) ?? "",
    email: (formData.get("email") as string) ?? "",
    message: (formData.get("message") as string) ?? "",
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
    return {
      success: true,
      message: "Thanks for reaching out! I'll get back to you soon.",
    };
  } catch {
    return {
      message: "Something went wrong. Please try again later.",
      fields: data,
    };
  }
}
