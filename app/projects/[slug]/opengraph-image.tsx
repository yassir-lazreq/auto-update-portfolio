import { ImageResponse } from "next/og";
import { getProfile } from "@/lib/config";
import { getProjectBySlug } from "@/lib/projects";
import { stripMarkdown } from "@/lib/utils";

export const alt = "Project";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ProjectOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  const profile = getProfile();
  const name = project?.name ?? slug;
  const description = project
    ? stripMarkdown(project.description ?? "Open-source project", 200)
    : "Open-source project";
  const color = project?.languageColor ?? "#6366f1";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px 96px",
          background: "#0d0f14",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "-25%",
            left: "-15%",
            width: 560,
            height: 560,
            borderRadius: 9999,
            background: color,
            opacity: 0.35,
            filter: "blur(130px)",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 40,
          }}
        >
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: 9999,
              background: color,
            }}
          />
          <span
            style={{
              fontSize: 26,
              color: "#a1a1aa",
              fontFamily: "monospace",
            }}
          >
            {profile.githubUsername} / projects
          </span>
        </div>
        <h1
          style={{
            fontSize: 84,
            lineHeight: 1.05,
            color: "#fff",
            fontWeight: 800,
            letterSpacing: -2,
            margin: 0,
          }}
        >
          {name}
        </h1>
        <p style={{ fontSize: 28, color: "#a1a1aa", margin: "28px 0 0", maxWidth: 860 }}>
          {description}
        </p>
      </div>
    ),
    { ...size }
  );
}
