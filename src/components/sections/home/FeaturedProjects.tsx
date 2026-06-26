import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { desc, eq } from "drizzle-orm";
import Section from "@/components/ui/Section";
import Button from "@/components/ui/Button";
import AnimatedSection from "@/components/ui/AnimatedSection";
import ProjectCard from "@/components/sections/projects/ProjectCard";

export default async function FeaturedProjects() {
  let featuredProjects: typeof projects.$inferSelect[] = [];

  try {
    featuredProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.featured, true))
      .orderBy(desc(projects.startDate))
      .limit(3);
  } catch {
    return null;
  }

  if (featuredProjects.length === 0) {
    return null;
  }

  return (
    <Section className="border-t border-border">
      <div className="flex items-end justify-between mb-10">
        <AnimatedSection>
          <h2 className="text-3xl font-bold">Featured Projects</h2>
          <p className="text-muted-foreground mt-2">
            A selection of my recent work
          </p>
        </AnimatedSection>
        <AnimatedSection delay={200}>
          <Button href="/projects" variant="ghost" size="sm">
            View All
            <svg
              className="ml-1 w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </Button>
        </AnimatedSection>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {featuredProjects.map((project, i) => (
          <AnimatedSection key={project.id} delay={i * 100}>
            <ProjectCard project={project} />
          </AnimatedSection>
        ))}
      </div>
    </Section>
  );
}
