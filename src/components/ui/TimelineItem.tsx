import type { WorkExperience } from "@/data/experience";
import { getSkillBySlug } from "@/data/skills";
import Badge from "@/components/ui/Badge";

interface TimelineItemProps {
  experience: WorkExperience;
}

function formatDate(dateStr: string): string {
  const [y, m] = dateStr.split("-");
  const date = new Date(Number(y), Number(m) - 1);
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short" });
}

function formatDateRange(start: string, end: string | null): string {
  const startStr = formatDate(start);
  const endStr = end ? formatDate(end) : "Present";
  return `${startStr} — ${endStr}`;
}

export default function TimelineItem({ experience }: TimelineItemProps) {
  return (
    <div className="relative pl-8 pb-12 last:pb-0 group">
      {/* Vertical line */}
      <div className="absolute left-[7px] top-1.5 bottom-0 w-px bg-border group-last:bg-transparent" />

      {/* Dot */}
      <div className="absolute left-0 top-1.5 w-[15px] h-[15px] rounded-full border-2 border-accent bg-background" />

      <div className="flex flex-col gap-1">
        {/* Date */}
        <span className="text-sm text-muted-foreground font-mono">
          {formatDateRange(experience.startDate, experience.endDate)}
        </span>

        {/* Role + Company */}
        <h3 className="text-lg font-semibold text-foreground">
          {experience.role}{" "}
          <span className="text-accent">@ {experience.company}</span>
        </h3>

        {/* Description */}
        <p className="text-muted-foreground text-sm leading-relaxed max-w-prose mt-1">
          {experience.description}
        </p>

        {/* Tech stack badges */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {experience.techStack.map((slug) => {
            const skill = getSkillBySlug(slug);
            return (
              <Badge key={slug} variant="outline">
                {skill ? skill.name : slug}
              </Badge>
            );
          })}
        </div>
      </div>
    </div>
  );
}
