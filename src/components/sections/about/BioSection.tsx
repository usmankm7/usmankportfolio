import Section from "@/components/ui/Section";
import AnimatedSection from "@/components/ui/AnimatedSection";

export default function BioSection() {
  return (
    <Section>
      <AnimatedSection>
        <div className="max-w-3xl space-y-5 text-muted-foreground leading-relaxed">
          <p className="text-lg text-foreground font-medium">
            I&apos;m a software engineer with over three years of experience building
            web and mobile applications that people use every day. I specialize in
            frontend development — crafting fast, accessible, and beautiful
            interfaces with React Native, Next.js, and React.
          </p>

          <p>
            My journey into engineering started with a curiosity about how things
            work. That curiosity evolved into a career building production
            applications for startups and established companies alike. I&apos;ve
            shipped mobile apps serving hundreds of thousands of users, built
            full-stack dashboards that process thousands of daily requests, and
            established engineering practices — like automated accessibility
            testing — that teams continue to rely on long after I&apos;ve moved on.
          </p>

          <p>
            Beyond the code, I care deeply about the craft of frontend. I believe
            that great interfaces come from understanding users, not just
            frameworks. I value clear communication, thoughtful code review, and
            shipping incrementally. When I&apos;m not building software, you&apos;ll
            find me exploring new technologies, contributing to open-source
            projects, or hiking in the mountains.
          </p>
        </div>
      </AnimatedSection>
    </Section>
  );
}
