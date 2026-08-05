export type EducationItem = {
  degree: string;
  school: string;
  period: string;
  location?: string;
  description: string;
};

export const education: EducationItem[] = [
  {
    degree: "Bachelor's Degree in Computer Science",
    school: "University",
    period: "2021 — 2024",
    location: "Algeria",
    description:
      "Graduated with a focus on software engineering, algorithms and database systems. Wrote my thesis on modern web architectures.",
  },
  {
    degree: "Self-Directed Learning",
    school: "Always",
    period: "Ongoing",
    description:
      "Continuously studying systems design, cloud architecture and AI — through books, courses, and building production projects.",
  },
];
