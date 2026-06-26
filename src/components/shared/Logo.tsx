import Link from "next/link";
import { siteConfig } from "@/data/site";

export default function Logo() {
  return (
    <Link
      href="/"
      className="text-lg font-bold text-foreground hover:text-accent transition-colors duration-200 tracking-tight"
    >
      {siteConfig.name.split(" ")[0]}
      <span className="text-accent">{siteConfig.name.split(" ")[1]}</span>
    </Link>
  );
}
