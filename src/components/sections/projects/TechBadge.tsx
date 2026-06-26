import { getSkillBySlug } from "@/data/skills";
import type { Skill } from "@/data/skills";

interface TechBadgeProps {
  skill: string; // slug
}

const categoryColors: Record<Skill["category"], string> = {
  frontend: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  backend: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  mobile: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
  language: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  database: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
  devops: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
};

const fallbackStyle = "bg-muted text-muted-foreground border-border";

export default function TechBadge({ skill }: TechBadgeProps) {
  const skillData = getSkillBySlug(skill);
  const colorClass = skillData ? categoryColors[skillData.category] : fallbackStyle;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors ${colorClass}`}
    >
      {skillData?.name ?? skill}
    </span>
  );
}
