import {
  pgTable,
  serial,
  text,
  boolean,
  date,
  jsonb,
} from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull(),
  longDescription: text("long_description"),
  techStack: text("tech_stack").array().notNull().default([]),
  role: text("role"),
  url: text("url"),
  githubUrl: text("github_url"),
  screenshots: jsonb("screenshots")
    .$type<{ src: string; alt: string }[]>()
    .default([]),
  featured: boolean("featured").notNull().default(false),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  createdAt: date("created_at").notNull().defaultNow(),
});
