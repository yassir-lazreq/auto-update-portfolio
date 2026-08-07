import { getEducation, getExperience } from "@/lib/config";
import { Reveal } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Timeline } from "@/components/timeline";

export function Experience() {
  const experience = getExperience();
  return (
    <section id="experience" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Experience"
          title="Where I've worked"
          description="Building products end-to-end — from the first commit to production."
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
          />
        </Reveal>
      </div>
    </section>
  );
}

export function Education() {
  const education = getEducation();
  return (
    <section id="education" className="relative scroll-mt-24 pb-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Education"
          title="How I learned to build"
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
