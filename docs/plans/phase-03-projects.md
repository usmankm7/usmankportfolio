# Phase 3: Projects Section

## Pre-requisites
- Phase 1 complete: Database (Neon + Drizzle) is set up, `projects` table exists with seed data, `db` singleton works, FeaturedProjects component queries and renders projects
- Phase 2 complete: Badge, Card, Section, Container, AnimatedSection components exist
- Placeholder `app/projects/page.tsx` exists (will be rewritten)
- No `app/projects/[slug]/` directory yet

## Goal

**Deliver the complete Projects browsing experience** — a vertically integrated feature going from database queries through to two new pages: a project grid listing all projects, and individual project detail pages for each project slug.

When this phase ships, visitors can browse all projects at `/projects`, click into any project at `/projects/[slug]`, and see full details including screenshots, tech stack, role, and links to live demos and GitHub repos.

## Vertical Slice: What Gets Built

```
DATA LAYER (already exists from Phase 1)
  ├── src/db/schema/projects.ts    (projects table — already defined)
  ├── src/db/index.ts              (DB connection — already defined)
  └── src/db/seed.ts               (seed data — enhance with more projects)
       │
       ▼
PROJECT COMPONENTS
  ├── src/components/sections/projects/TechBadge.tsx        (colored tech label)
  ├── src/components/sections/projects/ProjectCard.tsx       (grid card preview)
  ├── src/components/sections/projects/ProjectGrid.tsx       (responsive grid container)
  └── src/components/sections/projects/ProjectDetail.tsx     (full detail view)
       │
       ▼
PAGES
  ├── app/projects/page.tsx                                  (project grid listing)
  └── app/projects/[slug]/page.tsx                           (individual project detail)
```

## Files to Create/Modify

### Step 1: Enhance Seed Data

#### 1.1 `src/db/seed.ts` (MODIFY)
Add 2-3 more projects so there are 5-6 total. Ensure a mix of:
- At least 3 featured, at least 2 non-featured (to verify filtering)
- At least 1 ongoing project (`endDate: null`)
- At least 1 project with screenshots array populated
- Various roles: "Solo Developer", "Lead Frontend", "Contributor"

Re-run: `npx tsx src/db/seed.ts`

### Step 2: Project Components

#### 2.1 `src/components/sections/projects/TechBadge.tsx` (NEW)
Server Component accepting `{ skill: string }`:
- Renders a skill name (e.g. "React Native") as a small colored `<Badge>`
- Maps skill slug to a color category (frontend → blue, backend → green, mobile → purple, language → amber, etc.)
- Falls back to default Badge variant if skill not recognized
- This is the per-project tech label used in ProjectCard and ProjectDetail

#### 2.2 `src/components/sections/projects/ProjectCard.tsx` (NEW)
Server Component accepting `{ project }` (the full project row type):
- Displays: title, description (truncated to ~2 lines), tech stack as `<TechBadge>` row, role label, date range
- Wrapped in `<Card hover>` with a `<Link>` to `/projects/${project.slug}`
- If project has a live URL: small external link icon
- Subtle: featured projects can have a small "Featured" indicator
- Image: if `project.screenshots[0]` exists, show it as thumbnail via `next/image`

#### 2.3 `src/components/sections/projects/ProjectGrid.tsx` (NEW)
Server Component accepting `{ projects: Project[] }`:
- Responsive CSS grid: 1 column on mobile, 2 on `md`, 3 on `lg`
- Maps over projects, renders each as `<ProjectCard>`
- Gap between cards uses theme spacing tokens
- Empty state: if `projects` is empty, render "No projects yet" message

#### 2.4 `src/components/sections/projects/ProjectDetail.tsx` (NEW)
Server Component accepting `{ project }` (the full project row type):
- Full-width hero area: title, role, date range
- Tech stack as `<TechBadge>` row
- Screenshots: responsive image gallery if `screenshots` array has entries (each using `next/image` with proper sizing)
- Long description section (rendered as prose paragraphs)
- Action buttons: "View Live Demo" (if `url` exists), "View Source Code" (if `githubUrl` exists) — using `<Button>` component
- Back link to `/projects`

### Step 3: Pages

#### 3.1 `app/projects/page.tsx` (REWRITE)
Replace placeholder. Async Server Component:
```tsx
import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { desc } from "drizzle-orm";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import ProjectGrid from "@/components/sections/projects/ProjectGrid";

export const revalidate = 300; // ISR: revalidate every 5 min

export const metadata = {
  title: "Projects | Usman Khan",
  description: "Browse projects by Usman Khan — React Native, Next.js, React, and Node.js applications.",
};

export default async function ProjectsPage() {
  const allProjects = await db
    .select()
    .from(projects)
    .orderBy(desc(projects.startDate));

  return (
    <Container>
      <Section>
        <h1 className="text-4xl font-bold">Projects</h1>
        <p className="text-lg text-foreground/70 mt-2">
          A selection of projects I've built and contributed to.
        </p>
      </Section>
      <Section>
        <ProjectGrid projects={allProjects} />
      </Section>
    </Container>
  );
}
```

#### 3.2 `app/projects/[slug]/page.tsx` (NEW)
Async Server Component with dynamic route:
- `generateStaticParams`: queries all project slugs from DB so they're statically generated at build time
- `generateMetadata`: fetches the project by slug, returns dynamic `title`, `description`, and `openGraph` metadata
- Page body: wraps `<ProjectDetail project={project} />`
- Handles unknown slug: calls `notFound()` if no project matches (triggers the 404 page)

```tsx
import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import ProjectDetail from "@/components/sections/projects/ProjectDetail";

export const revalidate = 300;

export async function generateStaticParams() {
  const allProjects = await db.select({ slug: projects.slug }).from(projects);
  return allProjects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await db
    .select()
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);

  const project = result[0];
  if (!project) return { title: "Project Not Found" };

  return {
    title: `${project.title} | Usman Khan`,
    description: project.description,
    openGraph: {
      title: project.title,
      description: project.description,
      type: "article",
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await db
    .select()
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);

  const project = result[0];
  if (!project) notFound();

  return (
    <Container>
      <ProjectDetail project={project} />
    </Container>
  );
}
```

### Step 4: Optional — Update Homepage FeaturedProjects

#### 4.1 `src/components/sections/home/FeaturedProjects.tsx` (MODIFY — optional)
Consider reusing `<ProjectCard>` inside FeaturedProjects instead of rendering custom cards. This ensures visual consistency between the homepage spotlight and the projects grid. If ProjectCard has a "compact" mode or the same layout works for both contexts, this is a small refactor.

## Verification

1. `npm run dev` — site starts without errors
2. Visit `/projects` — all seed projects display in a responsive grid (1/2/3 cols)
3. Click a project card → navigates to `/projects/[slug]` — full detail page renders: title, description, tech badges, role, dates, screenshots, action links
4. Click "View Live Demo" or "View Source Code" — external links work
5. Back link on detail page returns to `/projects`
6. Navigate to `/projects/nonexistent-slug` — shows 404 page (not a crash)
7. Homepage FeaturedProjects section still works (may use ProjectCard now)
8. Resize to mobile: grid collapses to 1 column, detail page stacks vertically
9. `npm run build` — `/projects` and all `/projects/[slug]` pages statically generated (check build output for ○/● markers). ISR revalidation configured.
10. `npm run lint` — zero errors
