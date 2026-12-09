import { getUser } from "@/lib/sync";
import { getCachedVisibleProjects, getFeaturedProjects } from "@/lib/projects";
import { getTranslator } from "@/lib/i18n/server";
import { Hero } from "@/components/sections/hero";
import { About } from "@/components/sections/about";
import { Skills } from "@/components/sections/skills";
import { FeaturedProjects } from "@/components/projects/featured-projects";
import { Experience, Education } from "@/components/sections/experience";
import { Contact } from "@/components/sections/contact";

export const revalidate = 3600;

export default async function Home() {
  const { t } = await getTranslator();
  const [user, featured, visible] = await Promise.all([
    getUser(),
    getFeaturedProjects(),
    getCachedVisibleProjects(),
  ]);

  return (
    <>
      <Hero user={user} />
      <About user={user} />
      <Skills />
      <FeaturedProjects projects={featured} />
      <Experience />
      <Education />
      <Contact />
      <span className="sr-only">
        {t("home.projectCount", { count: visible.length })}
      </span>
    </>
  );
}
