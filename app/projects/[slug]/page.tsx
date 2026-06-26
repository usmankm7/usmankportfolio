import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { projects } from "@/db/schema/projects";
import { eq } from "drizzle-orm";
import Container from "@/components/ui/Container";
import ProjectDetail from "@/components/sections/projects/ProjectDetail";

export const revalidate = 300;

export async function generateStaticParams() {
  let slugs: { slug: string }[] = [];

  try {
    const allProjects = await db
      .select({ slug: projects.slug })
      .from(projects);
    slugs = allProjects;
  } catch {
    // DB unavailable — no static params generated
  }

  return slugs;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  try {
    const result = await db
      .select()
      .from(projects)
      .where(eq(projects.slug, slug))
      .limit(1);

    const project = result[0];
    if (!project) {
      return { title: "Project Not Found" };
    }

    return {
      title: project.title,
      description: project.description,
      openGraph: {
        title: project.title,
        description: project.description,
        type: "article",
        ...(project.screenshots?.[0] && {
          images: [{ url: project.screenshots[0].src }],
        }),
      },
    };
  } catch {
    return { title: "Project Not Found" };
  }
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let project: typeof projects.$inferSelect | undefined;

  try {
    const result = await db
      .select()
      .from(projects)
      .where(eq(projects.slug, slug))
      .limit(1);
    project = result[0];
  } catch {
    // DB error — will trigger notFound below
  }

  if (!project) {
    notFound();
  }

  return (
    <Container>
      <ProjectDetail project={project} />
    </Container>
  );
}
