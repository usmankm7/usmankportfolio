import Image from "next/image";
import Link from "next/link";
import type { projects } from "@/db/schema/projects";
import Section from "@/components/ui/Section";
import Button from "@/components/ui/Button";
import TechBadge from "@/components/sections/projects/TechBadge";

type Project = typeof projects.$inferSelect;

interface ProjectDetailProps {
  project: Project;
}

function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short" });
}

function formatDateRange(start: string | Date, end: string | Date | null): string {
  const startStr = formatDate(start);
  const endStr = end ? formatDate(end) : "Present";
  return `${startStr} — ${endStr}`;
}

export default function ProjectDetail({ project }: ProjectDetailProps) {
  const hasScreenshots = project.screenshots && project.screenshots.length > 0;
  const longDescParagraphs = project.longDescription
    ? project.longDescription.split("\n\n")
    : [project.description];

  return (
    <article>
      {/* Back link */}
      <Section className="pb-0">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors group"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="group-hover:-translate-x-0.5 transition-transform"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          Back to Projects
        </Link>
      </Section>

      {/* Hero */}
      <Section className="pb-8">
        {/* Featured indicator */}
        {project.featured && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-accent/10 text-accent uppercase tracking-wider mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-accent" />
            Featured Project
          </span>
        )}

        <h1 className="text-4xl md:text-5xl font-bold text-foreground tracking-tight">
          {project.title}
        </h1>

        <div className="flex flex-wrap items-center gap-4 mt-4 text-muted-foreground">
          {project.role && (
            <span className="text-sm font-medium text-foreground/80">
              {project.role}
            </span>
          )}
          <span className="text-sm">
            {formatDateRange(project.startDate, project.endDate)}
          </span>
        </div>

        {/* Tech stack */}
        <div className="flex flex-wrap gap-1.5 mt-6">
          {project.techStack.map((slug) => (
            <TechBadge key={slug} skill={slug} />
          ))}
        </div>
      </Section>

      {/* Screenshots gallery */}
      {hasScreenshots && (
        <Section className="py-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {project.screenshots!.map((screenshot, i) => (
              <div
                key={i}
                className="relative aspect-video rounded-xl overflow-hidden bg-muted border border-border/50"
              >
                <Image
                  src={screenshot.src}
                  alt={screenshot.alt}
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Body: description + actions */}
      <Section className="pt-8 border-t border-border">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-12">
          {/* Long description */}
          <div className="prose-custom space-y-4">
            {longDescParagraphs.map((paragraph, i) => (
              <p
                key={i}
                className="text-muted-foreground leading-relaxed text-[15px]"
              >
                {paragraph}
              </p>
            ))}
          </div>

          {/* Sidebar: action buttons */}
          <div className="space-y-3 lg:sticky lg:top-24 self-start">
            {project.url && (
              <Button
                href={project.url}
                variant="primary"
                size="lg"
                className="w-full"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mr-2"
                >
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" x2="21" y1="14" y2="3" />
                </svg>
                View Live Demo
              </Button>
            )}
            {project.githubUrl && (
              <Button
                href={project.githubUrl}
                variant="secondary"
                size="lg"
                className="w-full"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="mr-2"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
                View Source Code
              </Button>
            )}
          </div>
        </div>
      </Section>
    </article>
  );
}
