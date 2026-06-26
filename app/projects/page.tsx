import type { Metadata } from "next";
import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { desc } from "drizzle-orm";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import AnimatedSection from "@/components/ui/AnimatedSection";
import ProjectGrid from "@/components/sections/projects/ProjectGrid";

export const revalidate = 300; // ISR: revalidate every 5 minutes

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Browse projects by Usman Khan — React Native, Next.js, React, and Node.js applications.",
};

export default async function ProjectsPage() {
  let allProjects: typeof projects.$inferSelect[] = [];

  try {
    allProjects = await db
      .select()
      .from(projects)
      .orderBy(desc(projects.startDate));
  } catch {
    // Database unavailable — show empty state
  }

  return (
    <Container>
      <Section>
        <AnimatedSection>
          <h1 className="text-4xl font-bold text-foreground tracking-tight">
            Projects
          </h1>
          <p className="text-lg text-muted-foreground mt-2">
            A selection of projects I&apos;ve built and contributed to.
          </p>
        </AnimatedSection>
      </Section>

      <Section className="pt-0">
        <ProjectGrid projects={allProjects} />
      </Section>
    </Container>
  );
}
