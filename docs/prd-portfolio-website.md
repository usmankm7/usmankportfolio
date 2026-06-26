# PRD: Personal Portfolio Website

## Problem Statement

Usman Khan is a software engineer with over three years of experience specializing in frontend development (React Native, Next.js, React) with backend skills in Node.js and Python. He currently has no online presence to showcase his work, skills, and experience to potential employers, clients, or collaborators. Without a portfolio website, he misses opportunities to demonstrate his expertise, share project case studies, and provide a professional point of contact.

## Solution

A personal portfolio website built with Next.js that serves as Usman's professional online presence. The site presents his bio, work experience, technical skills, and featured projects in a polished, responsive design. It includes a contact form for inquiries and is backed by a cloud database for dynamic content like projects and contact messages. The site is statically rendered for performance with Incremental Static Regeneration for data-driven pages, ensuring fast load times and excellent SEO.

## Implementation Strategy: Vertical Slices

The project is built in **vertical slices** — each phase delivers a complete, shippable feature from data layer through to the UI. No phase leaves behind half-built scaffolding; every phase produces something a user can see and interact with.

| Phase | Feature | Data Source | User-Visible Deliverable |
|---|---|---|---|
| 1 | Site Shell + Home Page | Static + Database (projects) | Full homepage: navbar, hero, skills, featured projects, footer, dark mode |
| 2 | About Page | Static | Bio, work experience timeline, social links |
| 3 | Projects Section | Database (projects) | Project grid listing + individual project detail pages |
| 4 | Contact Section | Database (contact messages) | Contact form with server-side validation + persistence |
| 5 | Polish + SEO | All existing | OG metadata, sitemap, error pages, performance |

## User Stories

### Visitors (primary actors)

1. As a recruiter, I want to see Usman's work experience and skills at a glance, so that I can quickly assess whether he fits a role I'm hiring for.
2. As a potential client, I want to browse Usman's past projects with screenshots and descriptions, so that I can evaluate the quality and relevance of his work.
3. As a potential client, I want to understand what technologies Usman specializes in, so that I can determine if his stack matches my project needs.
4. As a visitor on mobile, I want the site to be fully responsive, so that I can browse comfortably on my phone.
5. As a visitor, I want to toggle between light and dark mode, so that I can read comfortably in any lighting condition.
6. As a visitor, I want the site to load quickly, so that I don't lose patience and leave.
7. As a recruiter, I want to see links to Usman's GitHub and live project demos, so that I can verify the quality of his code and shipped products.
8. As a visitor, I want to see a professional hero section with Usman's name and tagline immediately upon loading, so that I know whose site I'm on and what he does.
9. As a visitor, I want to see Usman's work history in a chronological timeline, so that I can understand his career progression.
10. As a fellow developer, I want to see what role Usman played on each project (solo, lead, contributor), so that I understand the scope of his contributions.
11. As a visitor, I want the site to have clear navigation (Home, About, Projects, Contact), so that I can easily find what I'm looking for.
12. As a visitor with JavaScript disabled, I want the contact form to still work, so that I can reach out regardless of my browser settings.
13. As a visitor, I want to see a custom 404 page if I navigate to a non-existent URL, so that I understand the page doesn't exist and can navigate back.
14. As a visitor, I want to see rich previews when sharing the site on social media or messaging apps, so that the link looks professional and informative.

### Content consumers (search engines, social platforms)

15. As a search engine crawler, I want the site to have proper metadata, a sitemap, and semantic HTML, so that I can index it accurately and rank it well.
16. As a social media platform, I want Open Graph and Twitter Card metadata on every page, so that shared links render with titles, descriptions, and images.

### Site owner (Usman)

17. As the site owner, I want to add new projects to my portfolio by inserting rows into the database, so that I can keep my portfolio up to date without redeploying.
18. As the site owner, I want to mark certain projects as "featured" so they appear prominently on the homepage, so that I can direct attention to my best work.
19. As the site owner, I want contact form submissions persisted to the database, so that I don't lose any inquiries.
20. As the site owner, I want my skills and experience stored as simple data files that I can edit directly in code, so that updating them is fast and doesn't require a database migration.
21. As the site owner, I want the site to build and deploy successfully with zero errors, so that I can ship updates confidently.
22. As the site owner, I want the site to score 90+ on Lighthouse performance, accessibility, SEO, and best-practices audits, so that it reflects well on my engineering standards.

## User Stories by Phase

### Phase 1: Site Shell + Home Page
Stories: 3, 4, 5, 6, 8, 11, 18, 21

### Phase 2: About Page
Stories: 1, 4, 5, 9

### Phase 3: Projects Section
Stories: 2, 7, 10, 17

### Phase 4: Contact Section
Stories: 12, 19

### Phase 5: Polish + SEO
Stories: 13, 14, 15, 16, 22

## Implementation Decisions

### Architecture

- **Rendering strategy**: All pages are statically generated at build time. Data-driven pages (projects listing, project detail) use Incremental Static Regeneration with a 5-minute revalidation window. This eliminates server runtime costs while keeping content fresh.
- **Component model**: Server Components by default. Only leaf-level interactive components (contact form, mobile navigation, theme toggle, scroll animations) are marked `"use client"`. This minimizes the JavaScript bundle shipped to the browser.
- **Directory structure**: Source code lives under a `src/` directory. The App Router remains at `src/app/`. Components are organized by feature/slice rather than by type.

### Data layer

- **Database**: Neon Serverless Postgres. Chosen for its native HTTP connection pooler that works with Next.js serverless functions without connection exhaustion, and its generous free tier.
- **ORM**: Drizzle ORM. TypeScript-first with full type inference from schema definitions, no code generation step, and a lightweight migration system via `drizzle-kit`.
- **Static data**: Skills, work experience, social links, and site configuration are stored as TypeScript data files. These change infrequently and benefit from tree-shaking at build time with zero runtime database queries.
- **Database schema — Projects table**: Columns for title, slug (unique, used in URLs), short description, long description, tech stack (array of strings referencing skill slugs), role, live URL, GitHub URL, screenshots (JSON array of `{src, alt}` objects), featured flag, start date, end date, and creation timestamp.
- **Database schema — Contact Messages table**: Columns for name, email, message body, read status, and creation timestamp.
- **Database connection**: A singleton `drizzle` instance created via the `neon-http` driver, initialized from the `DATABASE_URL` environment variable.

### Form handling

- **Technology**: React Server Actions with the `useActionState` hook. This provides progressive enhancement — the form submits and works without JavaScript, then hydrates for client-side validation feedback and pending states.
- **Validation**: Zod schema parsed server-side in the Server Action. Returns structured error objects that the client renders per-field.
- **Contact form flow**: User fills name/email/message → submits → Server Action validates → inserts into contact_messages table → returns success or error state → client re-renders with feedback.

### Styling

- **Framework**: Tailwind CSS v4 using the CSS-first configuration model (`@import "tailwindcss"` and `@theme inline {}` block in globals.css). No `tailwind.config.ts` file.
- **Design tokens**: Brand colors, spacing, border radii, shadows, and animation keyframes defined as CSS custom properties inside `@theme inline {}`.
- **Dark mode**: Class-based toggle (`.dark` on `<html>`). An inline script in the document head reads `localStorage` before first paint to prevent a flash of the wrong theme. Falls back to `prefers-color-scheme` on first visit.
- **Responsive design**: Mobile-first using Tailwind's standard breakpoints. Project grid flows from 1 column (mobile) to 2 (tablet) to 3 (desktop).
- **Animations**: CSS `@keyframes` for fade-in and slide-up, triggered via an IntersectionObserver-based client component. This avoids animation library bundle weight while still providing scroll-triggered entrance animations.

### SEO

- **Metadata API**: Template-based metadata in the root layout (`title.template`, `openGraph`, `twitter`) with per-page `generateMetadata` overrides for dynamic pages like project details.
- **Sitemap**: Dynamic `sitemap.ts` that includes all static routes and queries the database for all project slugs.
- **OG images**: Built-in Next.js image generation via `opengraph-image.tsx`.
- **Robots**: `robots.ts` with index/follow directives.

### Navigation

- **Desktop**: Horizontal sticky navbar with links to Home, About, Projects, and Contact.
- **Mobile**: Hamburger-triggered slide-out drawer with the same links.
- **Footer**: Social links (GitHub, LinkedIn, etc.) and copyright.

## Testing Decisions

### What makes a good test

Tests should verify externally observable behavior, not implementation details. A good test asserts on what the user sees or what the server returns — not on which internal function was called or how state was managed.

### Testing seams

1. **Page-level integration tests (highest seam, preferred)**: Each page is an async function that accepts no arguments and returns JSX. Seed the database with known data, render the page, and assert that the expected content appears in the output.
2. **Server Action tests (secondary seam)**: The contact form action accepts a `FormData` object and returns a typed state object. Test it with valid and invalid inputs, asserting on the returned state shape.
3. **Component tests (lowest seam, use sparingly)**: Individual interactive client components (ThemeToggle, MobileNav) can be tested for their interactive behavior.

### Prior art

This is a greenfield project with no existing test infrastructure. Tests will be added after the initial implementation using Vitest and Playwright. This is intentionally deferred to keep the MVP scope tight.

## Out of Scope

- Blog / articles section
- Admin panel / CMS
- Authentication / login
- Analytics
- CI/CD pipeline
- Internationalization / i18n
- Search functionality
- Comments or testimonials section
- Newsletter signup
- Animation libraries (no framer-motion in MVP)

## Further Notes

- The site is built on Next.js 16.2.9, which has breaking changes from earlier Next.js versions.
- The project uses Geist Sans and Geist Mono font families served via `next/font/google`.
- TypeScript strict mode is enabled. All code is fully typed.
- ESLint flat config with `eslint-config-next` core-web-vitals and TypeScript rules enforces code quality.
- The site is designed to be deployed to Vercel, but can be deployed to any platform that supports Next.js.
