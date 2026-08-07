import { ImageResponse } from "next/og";
import { getProfile } from "@/lib/config";

const profile = getProfile();

export const alt = `${profile.name} — ${profile.title}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/** GitHub profile photo as a data URL (cached), or null if unreachable. */
async function avatarDataUrl(username: string): Promise<string | null> {
  try {
    const res = await fetch(`https://github.com/${username}.png`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function OpenGraphImage() {
  const avatar = await avatarDataUrl(profile.githubUsername);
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
            top: "-20%",
            left: "-10%",
            width: 500,
            height: 500,
            borderRadius: 9999,
            background: "rgba(99,102,241,0.35)",
            filter: "blur(120px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-30%",
            right: "-10%",
            width: 500,
            height: 500,
            borderRadius: 9999,
            background: "rgba(217,70,239,0.3)",
            filter: "blur(120px)",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            marginBottom: 36,
          }}
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- ImageResponse cannot use next/image
            <img
              src={avatar}
              width={64}
              height={64}
              alt=""
              style={{ borderRadius: "50%", objectFit: "cover" }}
            />
          ) : (
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 16,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 800,
                fontSize: 28,
                background: "linear-gradient(135deg,#6366f1,#a855f7,#d946ef)",
                fontFamily: "monospace",
              }}
            >
              {profile.monogram}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 36, color: "#fff", fontWeight: 700 }}>{profile.name}</span>
            <span style={{ fontSize: 22, color: "#a1a1aa" }}>@{profile.githubUsername}</span>
          </div>
        </div>
        <h1
          style={{
            fontSize: 72,
            lineHeight: 1.1,
            color: "#fff",
            fontWeight: 800,
            letterSpacing: -2,
            margin: 0,
            maxWidth: 900,
          }}
        >
          {profile.title}
        </h1>
        <p style={{ fontSize: 26, color: "#a1a1aa", margin: "24px 0 0", maxWidth: 760 }}>
          {profile.shortBio}
        </p>
      </div>
    ),
    { ...size }
  );
}
