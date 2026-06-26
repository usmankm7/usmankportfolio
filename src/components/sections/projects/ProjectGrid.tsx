import type { projects } from "@/db/schema/projects";
import AnimatedSection from "@/components/ui/AnimatedSection";
import ProjectCard from "@/components/sections/projects/ProjectCard";

type Project = typeof projects.$inferSelect;

interface ProjectGridProps {
  projects: Project[];
}

export default function ProjectGrid({ projects }: ProjectGridProps) {
  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-muted-foreground"
          >
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-foreground mb-1">No projects yet</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          Projects will appear here once they&apos;re added to the database. Check back soon!
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {projects.map((project, i) => (
        <AnimatedSection key={project.id} delay={i * 100}>
          <ProjectCard project={project} />
        </AnimatedSection>
      ))}
    </div>
  );
}
