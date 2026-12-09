import { getEducation, getExperience } from "@/lib/config";
import { getTranslator } from "@/lib/i18n/server";
import { Reveal } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Timeline } from "@/components/timeline";

export async function Experience() {
  const { locale, t } = await getTranslator();
  const experience = getExperience(locale);
  return (
    <section id="experience" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow={t("experience.eyebrow")}
          title={t("experience.title")}
          description={t("experience.description")}
          align="left"
        />
        <Reveal>
          <Timeline
            items={experience.map((job) => ({
              title: job.role,
              subtitle: job.company,
              period: job.period,
              location: job.location,
              description: job.description,
              tags: job.stack,
              current: job.current,
              href: job.companyUrl,
            }))}
            currentLabel={t("experience.now")}
          />
        </Reveal>
      </div>
    </section>
  );
}

export async function Education() {
  const { locale, t } = await getTranslator();
  const education = getEducation(locale);
  return (
    <section id="education" className="relative scroll-mt-24 pb-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow={t("education.eyebrow")}
          title={t("education.title")}
          align="left"
        />
        <Reveal>
          <Timeline
            items={education.map((item) => ({
              title: item.degree,
              subtitle: item.school,
              period: item.period,
              location: item.location,
              description: item.description,
            }))}
          />
        </Reveal>
      </div>
    </section>
  );
}
