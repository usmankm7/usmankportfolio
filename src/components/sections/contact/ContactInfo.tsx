import { siteConfig } from "@/data/site";
import SocialLinks from "@/components/shared/SocialLinks";

export default function ContactInfo() {
  return (
    <div className="rounded-xl bg-surface border border-border/50 shadow-sm p-6 space-y-6">
      {/* Email */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
          Email
        </h3>
        <a
          href={`mailto:${siteConfig.email}`}
          className="inline-flex items-center gap-2.5 text-foreground hover:text-accent transition-colors group"
        >
          <span className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center shrink-0 group-hover:bg-accent/15 transition-colors">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-accent"
            >
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          </span>
          <span className="text-sm break-all">{siteConfig.email}</span>
        </a>
      </div>

      {/* Divider */}
      <div className="border-t border-border" />

      {/* Social */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
          Social
        </h3>
        <SocialLinks size={20} className="flex-col items-start gap-2" />
      </div>

      {/* Divider */}
      <div className="border-t border-border" />

      {/* Response time */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
          Response Time
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed">
          I typically respond within 24 hours. If it&apos;s urgent, feel free to
          reach out on LinkedIn.
        </p>
      </div>
    </div>
  );
}
