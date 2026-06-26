import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Section from "@/components/ui/Section";
import AnimatedSection from "@/components/ui/AnimatedSection";
import ContactForm from "@/components/sections/contact/ContactForm";
import ContactInfo from "@/components/sections/contact/ContactInfo";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Get in touch with Usman Khan. Send a message or connect on social media.",
};

export default function ContactPage() {
  return (
    <Container>
      <Section>
        <AnimatedSection>
          <h1 className="text-4xl font-bold text-foreground tracking-tight">
            Get In Touch
          </h1>
          <p className="text-lg text-muted-foreground mt-2">
            Have a question or want to work together? Send me a message.
          </p>
        </AnimatedSection>
      </Section>

      <Section className="pt-0">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <AnimatedSection>
              <ContactForm />
            </AnimatedSection>
          </div>
          <div className="lg:col-span-1">
            <AnimatedSection delay={150}>
              <ContactInfo />
            </AnimatedSection>
          </div>
        </div>
      </Section>
    </Container>
  );
}
