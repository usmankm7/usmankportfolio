import { experiences } from "@/data/experience";
import Section from "@/components/ui/Section";
import AnimatedSection from "@/components/ui/AnimatedSection";
import TimelineItem from "@/components/ui/TimelineItem";

export default function ExperienceTimeline() {
  return (
    <Section>
      <AnimatedSection>
        <h2 className="text-2xl font-bold text-foreground mb-8">
          Where I&apos;ve Worked
        </h2>
      </AnimatedSection>

      {experiences.map((experience, index) => (
        <AnimatedSection key={experience.id} delay={index * 100}>
          <TimelineItem experience={experience} />
        </AnimatedSection>
      ))}
    </Section>
  );
}
