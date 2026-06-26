import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  glass?: boolean;
}

export default function Card({ children, className = "", hover = false, glass = false }: CardProps) {
  return (
    <div
      className={`rounded-xl ${
        glass
          ? "glass"
          : "bg-surface border border-border/50"
      } shadow-sm p-6 ${
        hover
          ? "transition-all duration-300 hover:shadow-card-hover hover:-translate-y-1 cursor-pointer"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
