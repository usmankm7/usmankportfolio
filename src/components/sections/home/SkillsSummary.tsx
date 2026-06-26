import { skills, getSkillCategories, getCategoryLabel } from "@/data/skills";
import Section from "@/components/ui/Section";
import Badge from "@/components/ui/Badge";
import AnimatedSection from "@/components/ui/AnimatedSection";

const categoryIcons: Record<string, string> = {
  frontend: "🖥",
  backend: "⚙️",
  mobile: "📱",
  language: "💻",
  database: "🗄",
  devops: "🔧",
};

export default function SkillsSummary() {
  const categories = getSkillCategories();

  return (
    <Section className="border-t border-border">
      <AnimatedSection>
        <h2 className="text-3xl font-bold text-center mb-4">
          Technologies I Work With
        </h2>
        <p className="text-center text-muted-foreground mb-12 max-w-lg mx-auto">
          Tools and technologies I use to bring ideas to life
        </p>
      </AnimatedSection>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto">
        {categories.map((category, i) => {
          const categorySkills = skills.filter((s) => s.category === category);
          return (
            <AnimatedSection key={category} delay={i * 100}>
              <div className="bg-surface border border-border/50 rounded-xl p-5 hover:border-accent/30 hover:shadow-card-hover transition-all duration-300">
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-xl" aria-hidden="true">
                    {categoryIcons[category] ?? "•"}
                  </span>
                  <h3 className="text-sm font-semibold text-foreground">
                    {getCategoryLabel(category)}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categorySkills.map((skill) => (
                    <Badge key={skill.slug} variant="primary">
                      {skill.name}
                    </Badge>
                  ))}
                </div>
              </div>
            </AnimatedSection>
          );
        })}
      </div>
    </Section>
  );
}
