import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import AnimatedSection from "@/components/ui/AnimatedSection";
import BioSection from "@/components/sections/about/BioSection";
import ExperienceTimeline from "@/components/sections/about/ExperienceTimeline";
import SocialLinks from "@/components/shared/SocialLinks";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn about Usman Khan — a software engineer with over three years of experience in React Native, Next.js, React, and Node.js.",
};

export default function AboutPage() {
  return (
    <Container>
      {/* Page heading */}
      <Section>
        <AnimatedSection>
          <h1 className="text-4xl font-bold text-foreground tracking-tight">
            About Me
          </h1>
          <p className="text-lg text-muted-foreground mt-2">
            Who I am, what I do, and where I&apos;ve been.
          </p>
        </AnimatedSection>
      </Section>

      {/* Bio */}
      <BioSection />

      {/* Work experience timeline */}
      <ExperienceTimeline />

      {/* Connect / social links */}
      <Section>
        <AnimatedSection>
          <h2 className="text-2xl font-bold text-foreground mb-4">
            Connect
          </h2>
          <SocialLinks size={22} />
        </AnimatedSection>
      </Section>
    </Container>
  );
}
