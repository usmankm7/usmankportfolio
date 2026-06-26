# Phase 1: Site Shell + Home Page

## Pre-requisites
- Fresh Next.js 16.2.9 project scaffolded and running (`npm run dev` works)
- Tailwind CSS v4 with `@import "tailwindcss"` in `app/globals.css`
- Geist Sans + Geist Mono fonts configured in root layout
- TypeScript strict mode, ESLint flat config, `@/*` path alias all working

## Goal

**Deliver a complete, working homepage** — the first thing any visitor sees. This phase goes from static data and database schema all the way up to a polished, responsive homepage with dark mode, navigation, hero section, skills summary, and featured projects.

When this phase ships, the homepage at `/` is fully functional. Other routes (About, Projects, Contact) show placeholder pages or 404 — that's fine; they'll be built in later phases.

## Vertical Slice: What Gets Built

```
DATA LAYER
  ├── src/data/site.ts              (site config — name, tagline, etc.)
  ├── src/data/skills.ts            (skills list by category)
  ├── src/db/schema/projects.ts     (projects table — Drizzle schema)
  ├── src/db/index.ts               (database connection singleton)
  └── src/db/seed.ts                (seed 3-5 sample projects)
       │
       ▼
THEME + LAYOUT SHELL
  ├── app/globals.css               (expanded theme tokens, dark mode, animations)
  ├── app/layout.tsx                 (metadata, theme script, Header/Footer wrapper)
  ├── src/components/layout/Header.tsx      (sticky desktop navbar)
  ├── src/components/layout/MobileNav.tsx   (hamburger drawer — client component)
  ├── src/components/layout/Footer.tsx      (copyright, social links)
  ├── src/components/ui/ThemeToggle.tsx     (dark/light toggle — client component)
  ├── src/components/ui/Container.tsx       (max-width wrapper)
  ├── src/components/ui/Section.tsx         (page section with padding)
  ├── src/components/ui/Button.tsx          (reusable button/link)
  ├── src/components/ui/Card.tsx            (card wrapper with shadow)
  ├── src/components/ui/Badge.tsx           (inline pill/tag)
  └── src/components/shared/Logo.tsx        (site brand/name)
       │
       ▼
HOME PAGE SECTIONS
  ├── src/components/sections/home/HeroSection.tsx       (name, tagline, CTAs)
  ├── src/components/sections/home/SkillsSummary.tsx      (skills grouped by category)
  ├── src/components/sections/home/FeaturedProjects.tsx   (2-3 featured projects from DB)
  └── app/page.tsx                                        (assemble all sections)
```

## Files to Create/Modify

### Step 1: Data & Database Foundation

#### 1.1 `src/data/site.ts` (NEW)
Static config object:
```typescript
export const siteConfig = {
  name: "Usman Khan",
  tagline: "Software Engineer — React Native, Next.js & React",
  email: "usman@example.com",
  location: "Your City, Country",
  url: "https://usmankhan.dev",
};
```

#### 1.2 `src/data/skills.ts` (NEW)
Export `Skill` interface and `skills` array with categories: frontend, backend, mobile, language, database, devops. Populate with user's actual tech stack. Export `getSkillsByCategory(category)` helper.

#### 1.3 Install DB dependencies & configure
```bash
npm install drizzle-orm @neondatabase/serverless
npm install -D drizzle-kit tsx
```

#### 1.4 `.env.local` (NEW)
```
DATABASE_URL=postgresql://...
```

#### 1.5 `drizzle.config.ts` (NEW)
Drizzle Kit config pointing at `src/db/schema/index.ts`, outputting to `src/db/migrations/`, dialect `postgresql`, credentials from `DATABASE_URL`.

#### 1.6 `src/db/schema/projects.ts` (NEW)
Projects table: `id`, `title`, `slug` (unique), `description`, `longDescription` (nullable), `techStack` (text array), `role`, `url`, `githubUrl`, `screenshots` (jsonb), `featured` (boolean, default false), `startDate`, `endDate` (nullable), `createdAt`.

#### 1.7 `src/db/schema/index.ts` (NEW)
Barrel re-export of projects table.

#### 1.8 `src/db/index.ts` (NEW)
Singleton: `neon(process.env.DATABASE_URL!)` → `drizzle(sql, { schema })`.

#### 1.9 `src/db/seed.ts` (NEW)
Seed script inserting 3-5 sample projects. At least 2-3 should have `featured: true`.

#### 1.10 `package.json` — add scripts (MODIFY)
```json
"db:generate": "drizzle-kit generate",
"db:migrate": "drizzle-kit migrate",
"db:seed": "tsx src/db/seed.ts"
```

#### 1.11 Run migrations + seed
```bash
npx drizzle-kit generate && npx drizzle-kit migrate && npx tsx src/db/seed.ts
```

### Step 2: Theme + Layout Shell

#### 2.1 `app/globals.css` (MODIFY)
Expand `@theme inline {}` block:
- Brand colors: `--color-primary`, `--color-primary-dark`, `--color-accent`
- Surface colors: `--color-surface`, `--color-surface-dark`
- Spacing: `--spacing-section` (5rem)
- Border radius: `--radius-sm` through `--radius-xl`
- Shadows: `--shadow-card`, `--shadow-card-hover`
- Animations: `--animate-fade-in`, `--animate-slide-up`
- `@keyframes fade-in`, `@keyframes slide-up`
- Replace `@media (prefers-color-scheme: dark)` with `.dark { }` class selectors
- Body font-family and colors via CSS variables

#### 2.2 `app/layout.tsx` (MODIFY)
- Import `siteConfig`, use for `metadata` export (title template: `"%s | Usman Khan"`, description)
- Add inline `<script>` in `<head>` that reads `localStorage.theme` and applies `.dark` class before paint (prevents flash)
- Add `suppressHydrationWarning` to `<html>`
- Render `<Header />` and `<Footer />` around `{children}`
- Keep existing font configuration (Geist)

#### 2.3 `src/components/ui/Container.tsx` (NEW)
Server Component: `max-w-6xl mx-auto px-4 sm:px-6 lg:px-8`. Props: `children`, `className?`.

#### 2.4 `src/components/ui/Section.tsx` (NEW)
Server Component: `<section>` with `py-16 md:py-section`. Props: `children`, `className?`, `id?`.

#### 2.5 `src/components/ui/Button.tsx` (NEW)
Renders `<a>` if `href` provided, otherwise `<button>`. Variants: `primary` (filled brand), `secondary` (outlined), `ghost`. Sizes: `sm`, `md`, `lg`. Includes `disabled` state, `focus-visible:ring`, transition.

#### 2.6 `src/components/ui/Card.tsx` (NEW)
Server Component: `rounded-lg bg-surface shadow-card`. Props: `children`, `className?`, `hover?` (adds hover scale + shadow transition).

#### 2.7 `src/components/ui/Badge.tsx` (NEW)
Server Component: small rounded-full pill. Variants: `default`, `primary`, `outline`. Props: `children`, `variant?`, `className?`.

#### 2.8 `src/components/shared/Logo.tsx` (NEW)
Server Component: site name as styled text linking to `/`. Bold, primary color.

#### 2.9 `src/components/ui/ThemeToggle.tsx` (NEW)
Client Component (`"use client"`): sun/moon icon button. Reads initial state from `document.documentElement.classList.contains('dark')`. Toggles `.dark` class on `<html>`, persists to `localStorage.theme`. Uses `useState` + `useEffect` for hydration safety. `aria-label` for accessibility.

#### 2.10 `src/components/layout/Header.tsx` (NEW)
Server Component: sticky top with backdrop blur. Logo on left, nav links (Home, About, Projects, Contact) + ThemeToggle on right. Hidden on mobile (MobileNav handles that).

#### 2.11 `src/components/layout/MobileNav.tsx` (NEW)
Client Component (`"use client"`): hamburger button visible below `md` breakpoint. Opens full-screen overlay with nav links + ThemeToggle. Closes on link click or close button. `useState` for open/closed.

#### 2.12 `src/components/layout/Footer.tsx` (NEW)
Server Component: thin top border, copyright line, "Built with Next.js" attribution, social link icons (GitHub, LinkedIn with inline SVGs). Reads name from `siteConfig`.

### Step 3: Home Page Sections + Assembly

#### 3.1 `src/components/sections/home/HeroSection.tsx` (NEW)
Server Component:
- Large heading: `siteConfig.name`
- Subheading/tagline: `siteConfig.tagline`
- Short bio sentence
- Two `<Button>` CTAs: "View My Work" (href `/projects`) and "Get In Touch" (href `/contact`)
- Optional: profile photo via `next/image` (if placed at `public/images/profile.jpg`)
- Text centered on mobile, left-aligned on md+
- Generous vertical padding

#### 3.2 `src/components/sections/home/SkillsSummary.tsx` (NEW)
Server Component:
- Imports `skills` and `getSkillsByCategory` from data file
- Groups skills by category with labels: "Frontend", "Backend", "Mobile", "Languages", etc.
- Renders each skill as a `<Badge>`
- Uses `<Section>` wrapper, heading "Technologies I Work With"

#### 3.3 `src/components/sections/home/FeaturedProjects.tsx` (NEW)
Async Server Component:
- Queries DB: `db.select().from(projects).where(eq(projects.featured, true)).orderBy(desc(projects.startDate)).limit(3)`
- Renders each as a `<Card>` with title, description, tech badges, role, and links
- Heading: "Featured Projects" with link to `/projects`
- Uses `<Section>` wrapper

#### 3.4 `app/page.tsx` (REWRITE)
Replace default create-next-app content. Server Component that composes:
```tsx
<HeroSection />
<SkillsSummary />
<FeaturedProjects />
```

### Step 4: Placeholder Pages

Create minimal placeholder pages so navigation links don't 404:

#### 4.1 `app/about/page.tsx` (NEW)
```tsx
export default function AboutPage() {
  return <p>About page coming soon.</p>;
}
```

#### 4.2 `app/projects/page.tsx` (NEW)
```tsx
export default function ProjectsPage() {
  return <p>Projects page coming soon.</p>;
}
```

#### 4.3 `app/contact/page.tsx` (NEW)
```tsx
export default function ContactPage() {
  return <p>Contact page coming soon.</p>;
}
```

## Verification

1. Create a Neon database and set `DATABASE_URL` in `.env.local`
2. `npm run db:generate && npm run db:migrate && npm run db:seed` — all succeed
3. `npm run dev` — site starts without errors
4. Visit `/` — see Header, Hero (name, tagline, CTAs), Skills (grouped by category), Featured Projects (from DB), Footer
5. Click theme toggle — dark/light switches, persists on reload, no flash
6. Resize to mobile — Header hides, hamburger works, sections stack vertically
7. Click nav links — Home, About, Projects, Contact all load (placeholders for non-home pages)
8. `npm run build` — builds successfully, home page shows as statically generated
9. `npm run lint` — zero errors
