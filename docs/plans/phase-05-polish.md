# Phase 5: Polish + SEO

## Pre-requisites
- All four prior phases complete: homepage, about page, projects section, and contact section are all fully functional
- All pages render correctly at their routes
- Database is set up with seed data
- Dark mode, mobile nav, and all interactive components work

## Goal

**Polish every page for production readiness.** This phase adds comprehensive SEO metadata to all pages, generates a sitemap and robots.txt, creates an OG image for social sharing, adds custom error pages (404, global error boundary), a scroll-to-top button, and security headers. Performance optimization ensures 90+ Lighthouse scores across all audits.

When this phase ships, the site is production-ready: search-engine optimized, socially shareable, resilient to errors, and performant.

## Vertical Slice: What Gets Built

```
SEO FILES
  ├── app/layout.tsx                    (enhance root metadata template)
  ├── app/sitemap.ts                    (dynamic sitemap with all routes + project slugs)
  ├── app/robots.ts                     (robots.txt with sitemap reference)
  └── app/opengraph-image.tsx           (auto-generated OG image)
       │
       ▼
ERROR HANDLING
  ├── app/not-found.tsx                 (custom 404 page)
  └── app/error.tsx                     (global error boundary)
       │
       ▼
UX ENHANCEMENTS
  ├── src/components/layout/ScrollToTop.tsx  (floating scroll-to-top button)
  └── next.config.ts                        (security headers, image config)
       │
       ▼
PERFORMANCE
  └── (audit + fix any issues)
```

## Files to Create/Modify

### Step 1: SEO Metadata

#### 1.1 `app/layout.tsx` (MODIFY — enhance metadata)
Enhance the root `metadata` export with:
- `metadataBase: new URL(siteConfig.url)` — required for resolving relative OG image URLs
- `title.template`: `"%s | Usman Khan"`, `default`: `"Usman Khan — Software Engineer"`
- `description`: compelling 1-2 sentence description
- `openGraph`: `type: "website"`, `locale: "en_US"`, `siteName`, title, description, `images: [{ url: "/og-image.png", width: 1200, height: 630 }]`
- `twitter`: `card: "summary_large_image"`, title, description, images
- `robots`: `{ index: true, follow: true, googleBot: { index: true, follow: true } }`
- `keywords`: relevant tech keywords
- `alternates`: `{ canonical: siteConfig.url }`

#### 1.2 `app/sitemap.ts` (NEW)
Dynamic sitemap generation using Next.js `MetadataRoute.Sitemap`:
```typescript
import { MetadataRoute } from "next";
import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { siteConfig } from "@/data/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const allProjects = await db.select({ slug: projects.slug }).from(projects);

  const projectEntries: MetadataRoute.Sitemap = allProjects.map((p) => ({
    url: `${siteConfig.url}/projects/${p.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [
    {
      url: siteConfig.url,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${siteConfig.url}/about`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteConfig.url}/projects`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteConfig.url}/contact`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...projectEntries,
  ];
}
```

#### 1.3 `app/robots.ts` (NEW)
```typescript
import { MetadataRoute } from "next";
import { siteConfig } from "@/data/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
```

#### 1.4 `app/opengraph-image.tsx` (NEW)
Use Next.js `ImageResponse` to generate a dynamic OG image:
- Dark background with site name and tagline
- Geist font loaded for text rendering
- Subtle gradient or accent border
- Dimensions: 1200×630
- This auto-generates `/opengraph-image.png` at build time

```typescript
import { ImageResponse } from "next/og";
import { siteConfig } from "@/data/site";

export const runtime = "edge";
export const alt = siteConfig.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(to bottom right, #0f172a, #1e293b)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          fontFamily: "Geist Sans",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
          }}
        >
          <div
            style={{
              fontSize: 72,
              fontWeight: 700,
              color: "#f1f5f9",
              letterSpacing: "-0.02em",
            }}
          >
            {siteConfig.name}
          </div>
          <div
            style={{
              fontSize: 36,
              color: "#94a3b8",
              maxWidth: 800,
              textAlign: "center",
            }}
          >
            {siteConfig.tagline}
          </div>
          <div
            style={{
              marginTop: 20,
              width: 200,
              height: 4,
              background: "linear-gradient(to right, #3b82f6, #8b5cf6)",
              borderRadius: 2,
            }}
          />
        </div>
      </div>
    ),
    { ...size }
  );
}
```

### Step 2: Error Handling

#### 2.1 `app/not-found.tsx` (NEW)
```tsx
import Link from "next/link";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function NotFound() {
  return (
    <Container>
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
        <h1 className="text-6xl font-bold">404</h1>
        <p className="text-xl mt-4 text-foreground/70">
          This page doesn't exist.
        </p>
        <Button href="/" className="mt-8">
          Go Home
        </Button>
      </div>
    </Container>
  );
}
```

#### 2.2 `app/error.tsx` (NEW)
Client Component (`"use client"`):
```tsx
"use client";

import { useEffect } from "react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container>
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
        <h1 className="text-4xl font-bold">Something went wrong</h1>
        <p className="text-lg mt-4 text-foreground/70">
          An unexpected error occurred. Please try again.
        </p>
        <Button onClick={reset} className="mt-8">
          Try Again
        </Button>
      </div>
    </Container>
  );
}
```

### Step 3: UX Enhancements

#### 3.1 `src/components/layout/ScrollToTop.tsx` (NEW)
Client Component (`"use client"`):
- Floating button in the bottom-right corner
- Only visible after scrolling down past a threshold (e.g. 300px)
- Smooth scrolls to top on click
- Uses `useState` for visibility + `useEffect` for scroll listener
- Accessible: `aria-label="Scroll to top"`
- Animated entrance (fade in when scrolled, fade out when at top)
- Icon: up arrow (inline SVG or Unicode character)

#### 3.2 `app/layout.tsx` (MODIFY)
Add `<ScrollToTop />` inside the root layout (after Footer).

### Step 4: Security Headers

#### 4.1 `next.config.ts` (MODIFY)
Add headers configuration:
```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
```

### Step 5: Performance Audit

Run Lighthouse in Chrome DevTools on each page. Target: 90+ on all categories.

Common fixes if scores are low:
- Ensure `next/image` is used for all images (not `<img>`)
- Verify fonts use `next/font/google` (already configured)
- Check that client components are minimal (only interactive leaves)
- Verify ISR is working (check build output for revalidation)
- Ensure no layout shift from theme toggle (the inline script prevents this)

## Verification

1. `npm run dev` — all pages load without errors
2. View source on any page — `<meta>` tags present with OG, Twitter, title, description
3. Visit `/sitemap.xml` — XML sitemap renders with all routes and project slugs
4. Visit `/robots.txt` — robots.txt renders with sitemap reference
5. Visit `/opengraph-image.png` — generated OG image renders (1200×630)
6. Navigate to `/nonexistent-page` — custom 404 page renders with "Go Home" link
7. Test error boundary — (temporarily throw in a page to verify error.tsx renders)
8. Scroll down on any page — ScrollToTop button appears, click → smooth scroll to top
9. Check response headers — `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` present
10. Share URL on Twitter/Facebook debugger — OG card preview renders correctly
11. Run Lighthouse on each page — all scores 90+
12. `npm run build` — zero errors, all pages statically generated, ISR configured
13. `npm run lint` — zero errors
