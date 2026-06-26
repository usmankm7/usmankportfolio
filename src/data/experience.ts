export interface WorkExperience {
  id: string;
  company: string;
  role: string;
  startDate: string;     // "YYYY-MM"
  endDate: string | null; // null = current position
  description: string;
  techStack: string[];    // references skill slugs from skills.ts
}

export const experiences: WorkExperience[] = [
  {
    id: "1",
    company: "TechCorp",
    role: "Senior Frontend Engineer",
    startDate: "2024-01",
    endDate: null, // current
    description:
      "Leading development of a cross-platform mobile application serving 500K+ users. Architecting reusable component libraries in React Native and driving adoption of TypeScript across the frontend team. Collaborating with design to implement a new design system that reduced UI development time by 40%.",
    techStack: ["react-native", "typescript", "react", "redux", "nodejs"],
  },
  {
    id: "2",
    company: "StartupXYZ",
    role: "Full Stack Engineer",
    startDate: "2022-03",
    endDate: "2023-12",
    description:
      "Built and shipped the company's customer-facing dashboard using Next.js and Tailwind CSS. Developed REST APIs with Express and MongoDB handling 10K+ daily requests. Set up CI/CD pipelines with GitHub Actions, reducing deployment time from hours to minutes.",
    techStack: ["nextjs", "tailwindcss", "nodejs", "express", "mongodb", "github-actions"],
  },
  {
    id: "3",
    company: "Freelance",
    role: "Mobile Developer",
    startDate: "2021-06",
    endDate: "2022-02",
    description:
      "Developed and launched two React Native apps from scratch for clients in the health-tech and e-commerce spaces. Integrated third-party APIs for payments, push notifications, and analytics. Both apps achieved 4.5+ star ratings on the App Store and Google Play.",
    techStack: ["react-native", "typescript", "javascript", "redux"],
  },
  {
    id: "4",
    company: "DevAgency",
    role: "Junior Frontend Developer",
    startDate: "2020-08",
    endDate: "2021-05",
    description:
      "Built responsive marketing websites and internal tools for clients across education, finance, and retail industries. Collaborated closely with designers to deliver pixel-perfect implementations. Introduced automated accessibility testing that became a standard practice across the agency.",
    techStack: ["react", "javascript", "html-css", "tailwindcss", "git"],
  },
];
