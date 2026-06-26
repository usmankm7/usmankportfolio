import { Suspense } from "react";
import HeroSection from "@/components/sections/home/HeroSection";
import SkillsSummary from "@/components/sections/home/SkillsSummary";
import FeaturedProjects from "@/components/sections/home/FeaturedProjects";
import Card from "@/components/ui/Card";

function FeaturedProjectsFallback() {
  return (
    <section className="py-16 md:py-section border-t border-border">
      <h2 className="text-3xl font-bold mb-8">Featured Projects</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="h-48 animate-pulse">
            <div className="h-4 bg-muted rounded w-3/4 mb-3" />
            <div className="h-3 bg-muted rounded w-full mb-2" />
            <div className="h-3 bg-muted rounded w-2/3" />
          </Card>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <HeroSection />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Suspense fallback={<FeaturedProjectsFallback />}>
          <FeaturedProjects />
        </Suspense>
        <SkillsSummary />
      </div>
    </>
  );
}
