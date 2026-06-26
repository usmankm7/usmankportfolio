export interface Skill {
  slug: string;
  name: string;
  category: "frontend" | "backend" | "mobile" | "language" | "database" | "devops";
  proficiency: 1 | 2 | 3 | 4 | 5;
}

export const skills: Skill[] = [
  // Frontend
  { slug: "react", name: "React", category: "frontend", proficiency: 5 },
  { slug: "nextjs", name: "Next.js", category: "frontend", proficiency: 5 },
  { slug: "tailwindcss", name: "Tailwind CSS", category: "frontend", proficiency: 5 },
  { slug: "html-css", name: "HTML & CSS", category: "frontend", proficiency: 5 },
  { slug: "redux", name: "Redux", category: "frontend", proficiency: 4 },

  // Mobile
  { slug: "react-native", name: "React Native", category: "mobile", proficiency: 5 },

  // Backend
  { slug: "nodejs", name: "Node.js", category: "backend", proficiency: 4 },
  { slug: "python", name: "Python", category: "backend", proficiency: 3 },
  { slug: "express", name: "Express", category: "backend", proficiency: 4 },

  // Languages
  { slug: "typescript", name: "TypeScript", category: "language", proficiency: 5 },
  { slug: "javascript", name: "JavaScript", category: "language", proficiency: 5 },

  // Database
  { slug: "postgresql", name: "PostgreSQL", category: "database", proficiency: 3 },
  { slug: "mongodb", name: "MongoDB", category: "database", proficiency: 3 },

  // DevOps
  { slug: "git", name: "Git", category: "devops", proficiency: 5 },
  { slug: "github-actions", name: "GitHub Actions", category: "devops", proficiency: 3 },
];

const categoryLabels: Record<Skill["category"], string> = {
  frontend: "Frontend",
  backend: "Backend",
  mobile: "Mobile",
  language: "Languages",
  database: "Databases",
  devops: "DevOps & Tools",
};

export function getSkillsByCategory(category: Skill["category"]): Skill[] {
  return skills.filter((s) => s.category === category);
}

export function getSkillCategories(): Skill["category"][] {
  return [...new Set(skills.map((s) => s.category))];
}

export function getCategoryLabel(category: Skill["category"]): string {
  return categoryLabels[category];
}

export function getSkillBySlug(slug: string): Skill | undefined {
  return skills.find((s) => s.slug === slug);
}
