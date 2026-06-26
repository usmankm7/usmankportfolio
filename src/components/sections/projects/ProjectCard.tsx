import Link from "next/link";
import Image from "next/image";
import type { projects } from "@/db/schema/projects";
import Card from "@/components/ui/Card";
import TechBadge from "@/components/sections/projects/TechBadge";

type Project = typeof projects.$inferSelect;

interface ProjectCardProps {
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

export default function ProjectCard({ project }: ProjectCardProps) {
  const thumbnail = project.screenshots?.[0];

  return (
    <Link href={`/projects/${project.slug}`} className="block h-full">
      <Card hover className="h-full flex flex-col group">
        {/* Top accent line */}
        <div className="absolute top-0 left-6 right-6 h-0.5 bg-accent/0 group-hover:bg-accent/40 transition-colors duration-300 rounded-full" />

        {/* Thumbnail */}
        {thumbnail && (
          <div className="relative w-full aspect-video mb-4 rounded-lg overflow-hidden bg-muted">
            <Image
              src={thumbnail.src}
              alt={thumbnail.alt}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </div>
        )}

        {/* Featured badge */}
        {project.featured && (
          <span className="inline-flex self-start items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent/10 text-accent uppercase tracking-wider mb-2">
            <span className="w-1 h-1 rounded-full bg-accent" />
            Featured
          </span>
        )}

        {/* Title */}
        <h3 className="text-lg font-semibold mb-1.5 group-hover:text-accent transition-colors duration-200">
          {project.title}
        </h3>

        {/* Description */}
        <p className="text-sm text-muted-foreground mb-4 line-clamp-2 leading-relaxed flex-1">
          {project.description}
        </p>

        {/* Tech stack */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {project.techStack.slice(0, 4).map((slug) => (
            <TechBadge key={slug} skill={slug} />
          ))}
          {project.techStack.length > 4 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs text-muted-foreground bg-muted">
              +{project.techStack.length - 4}
            </span>
          )}
        </div>

        {/* Bottom row: role + date */}
        <div className="flex items-center justify-between pt-3 border-t border-border/50">
          {project.role && (
            <p className="text-xs text-muted-foreground/70 truncate mr-2">
              {project.role}
            </p>
          )}
          <span className="text-xs text-muted-foreground/50 shrink-0">
            {formatDateRange(project.startDate, project.endDate)}
          </span>
        </div>
      </Card>
    </Link>
  );
}
