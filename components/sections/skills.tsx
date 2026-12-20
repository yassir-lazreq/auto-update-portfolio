import { skillCategories } from "@/content/skills";
import { getTranslator } from "@/lib/i18n/server";
import { Reveal } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Card } from "@/components/ui/card";

export async function Skills() {
  const { locale, t } = await getTranslator();
  return (
    <section id="skills" className="relative scroll-mt-24 overflow-hidden py-24">
      <div
        className="pointer-events-none absolute left-1/2 top-0 size-[30rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[150px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow={t("skills.eyebrow")}
          title={t("skills.title")}
          description={t("skills.description")}
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {skillCategories.map((category, categoryIndex) => (
            <Reveal key={category.title} delay={categoryIndex * 0.06} className="min-w-0">
              <Card className="group h-full p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  {locale === "en" ? (category.titleEn ?? category.title) : category.title}
                </h3>
                <ul className="mt-5 flex flex-wrap gap-2">
                  {category.skills.map((skill) => (
                    <li key={skill.name}>
                      <span
                        title={skill.name}
                        className="group/skill inline-flex cursor-default items-center gap-2 rounded-full border border-border bg-background/50 px-3 py-1.5 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/10 hover:shadow-md hover:shadow-primary/10"
                      >
                        <skill.icon
                          className="size-4 transition-transform duration-200 group-hover/skill:scale-125"
                          style={skill.color ? { color: skill.color } : undefined}
                          aria-hidden
                        />
                        <span className="text-muted-foreground transition-colors group-hover/skill:text-foreground">
                          {skill.name}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
