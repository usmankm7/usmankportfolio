import { siteConfig } from "@/data/site";
import SocialLinks from "@/components/shared/SocialLinks";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-surface-elevated/50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Brand */}
          <div className="flex flex-col items-center md:items-start gap-1">
            <span className="text-sm font-semibold text-foreground">
              {siteConfig.name}
            </span>
            <p className="text-xs text-muted-foreground">
              &copy; {year} All rights reserved.
            </p>
          </div>

          {/* Social links */}
          <SocialLinks />

          <p className="text-xs text-muted-foreground/60">
            Built with Next.js &amp; Tailwind CSS
          </p>
        </div>
      </div>
    </footer>
  );
}
