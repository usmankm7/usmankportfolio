# Phase 2: About Page

## Pre-requisites
- Phase 1 complete: Header, Footer, MobileNav, ThemeToggle, Container, Section, Button, Card, Badge, Logo all exist
- `globals.css` has expanded theme tokens, dark mode, and animations
- Placeholder `app/about/page.tsx` exists (will be rewritten)

## Goal

**Deliver a complete, working About page** — a vertically integrated page that shows Usman's professional bio, work experience timeline, and social links. Everything from static data files through to rendered UI.

When this phase ships, visitors can navigate to `/about` and see a full professional profile. The experience timeline, bio, and social links are all fully functional.

## Vertical Slice: What Gets Built

```
DATA LAYER
  ├── src/data/experience.ts       (work history entries)
  └── src/data/socials.ts          (social media links)
       │
       ▼
SHARED COMPONENTS
  ├── src/components/ui/TimelineItem.tsx      (single experience entry)
  ├── src/components/ui/AnimatedSection.tsx   (scroll-triggered fade-in)
  └── src/components/shared/SocialLinks.tsx   (icon row)
       │
       ▼
ABOUT PAGE SECTIONS
  ├── src/components/sections/about/BioSection.tsx            (2-3 paragraph bio)
  ├── src/components/sections/about/ExperienceTimeline.tsx     (timeline of all experiences)
  └── app/about/page.tsx                                       (assemble sections)
```

## Files to Create/Modify

### Step 1: Data Layer

#### 1.1 `src/data/experience.ts` (NEW)
```typescript
export interface WorkExperience {
  id: string;
  company: string;
  role: string;
  startDate: string;     // "YYYY-MM"
  endDate: string | null; // null = current position
  description: string;
  techStack: string[];    // references skill slugs from skills.ts
}

export const experiences: WorkExperience[] = [
  // 3-4 entries, most recent first
];
```

#### 1.2 `src/data/socials.ts` (NEW)
```typescript
export interface SocialLink {
  platform: string;  // "GitHub", "LinkedIn", "Email"
  url: string;
  icon: string;      // "github" | "linkedin" | "email" — used for icon lookup
}

export const socials: SocialLink[] = [
  // GitHub, LinkedIn, Email entries
];
```

### Step 2: Shared/UI Components

#### 2.1 `src/components/ui/TimelineItem.tsx` (NEW)
Server Component accepting `{ experience: WorkExperience }`:
- Vertical timeline layout: left column has date range (e.g. "Jan 2025 — Present"), right column has content
- Right column: company name (bold), role (colored), description paragraph, tech stack as `<Badge>` components
- Connected by a vertical line with a dot on the date side
- Responsive: date above content on mobile (stacks vertically), side-by-side on md+
- "Present" label when `endDate` is null

#### 2.2 `src/components/ui/AnimatedSection.tsx` (NEW)
Client Component (`"use client"`) accepting `{ children, className? }`:
- Uses `IntersectionObserver` to detect when the element enters viewport
- Initially: `opacity-0 translate-y-8`, transitions to `opacity-100 translate-y-0` on reveal
- `threshold: 0.1` (reveals when 10% visible)
- Disconnects observer after first reveal (animates once per page load)
- Checks `prefers-reduced-motion`: skips animation entirely if user prefers reduced motion
- Wraps children in a `<div>` with `transition-all duration-700`

#### 2.3 `src/components/shared/SocialLinks.tsx` (NEW)
Server Component:
- Imports `socials` from data file
- Renders a horizontal row of icon links
- Each link: accessible SVG icon + `aria-label`
- Inline SVGs for GitHub, LinkedIn; email can use a mail icon
- Subtle hover color transition
- Used by About page and later by Footer and Contact page

### Step 3: About Page Sections

#### 3.1 `src/components/sections/about/BioSection.tsx` (NEW)
Server Component:
- 2-3 paragraphs of professional bio
- Content: years of experience, primary focus areas (React Native, Next.js, React), backend skills (Node.js, Python), what kind of problems are most interesting to solve
- Can hardcode the paragraphs directly in the component
- Heading: no separate heading — bio flows naturally as the intro
- Wrapped in `<Section>` and `<AnimatedSection>`

#### 3.2 `src/components/sections/about/ExperienceTimeline.tsx` (NEW)
Server Component:
- Imports `experiences` from data file
- Heading: "Where I've Worked"
- Renders each experience as a `<TimelineItem>`, most recent first
- Each item wrapped in `<AnimatedSection>` for staggered scroll reveal
- Wrapped in `<Section>`

### Step 4: Page Assembly

#### 4.1 `app/about/page.tsx` (REWRITE)
Replace placeholder. Server Component:
```tsx
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import BioSection from "@/components/sections/about/BioSection";
import ExperienceTimeline from "@/components/sections/about/ExperienceTimeline";
import SocialLinks from "@/components/shared/SocialLinks";

export const metadata = {
  title: "About | Usman Khan",
  description: "Learn about Usman Khan's experience as a software engineer.",
};

export default function AboutPage() {
  return (
    <Container>
      <Section>
        <h1 className="text-4xl font-bold">About Me</h1>
      </Section>
      <BioSection />
      <ExperienceTimeline />
      <Section>
        <h2 className="text-2xl font-semibold mb-4">Connect</h2>
        <SocialLinks />
      </Section>
    </Container>
  );
}
```

### Step 5: Update Footer (Enhancement)

#### 5.1 `src/components/layout/Footer.tsx` (MODIFY)
Replace hardcoded social link SVGs with `<SocialLinks />` component (now shared between About page and Footer).

## Verification

1. `npm run dev` — site starts without errors
2. Visit `/about` — bio text renders, experience timeline shows all entries with correct dates, tech badges
3. Scroll down — each timeline item fades in as it enters viewport (staggered animation)
4. Social links render with GitHub, LinkedIn icons
5. Footer now uses the same SocialLinks component
6. Resize to mobile — timeline stacks vertically (date above content), bio text readable
7. Dark mode toggle works on About page
8. Navigate from Home → About via nav — smooth, no errors
9. `npm run build` — About page statically generated (○ or ● in build output)
10. `npm run lint` — zero errors
