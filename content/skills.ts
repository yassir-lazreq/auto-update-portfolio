import {
  SiNextdotjs,
  SiReact,
  SiTypescript,
  SiJavascript,
  SiTailwindcss,
  SiVite,
  SiRedux,
  SiFramer,
} from "react-icons/si";
import {
  SiNodedotjs,
  SiExpress,
  SiNestjs,
  SiFastapi,
  SiGraphql,
  SiPrisma,
} from "react-icons/si";
import {
  SiPostgresql,
  SiMysql,
  SiMongodb,
  SiRedis,
  SiSqlite,
} from "react-icons/si";
import {
  SiGooglecloud,
  SiFirebase,
  SiSupabase,
  SiVercel,
  SiRailway,
} from "react-icons/si";
import {
  SiDocker,
  SiKubernetes,
  SiGithubactions,
  SiTerraform,
  SiNginx,
} from "react-icons/si";
import {
  SiTensorflow,
  SiPytorch,
  SiLangchain,
  SiHuggingface,
} from "react-icons/si";
import { SiPython, SiGo, SiRust, SiCplusplus, SiPhp, SiGnubash } from "react-icons/si";
import {
  SiGit,
  SiLinux,
  SiPostman,
  SiFigma,
  SiNotion,
  SiVim,
} from "react-icons/si";
import { Cloud, BrainCircuit } from "lucide-react";
import type { IconType } from "react-icons";
import type { LucideIcon } from "lucide-react";

export type SkillCategory = {
  title: string;
  skills: { name: string; icon: IconType | LucideIcon; color?: string }[];
};

export const skillCategories: SkillCategory[] = [
  {
    title: "Frontend",
    skills: [
      { name: "Next.js", icon: SiNextdotjs },
      { name: "React", icon: SiReact, color: "#61DAFB" },
      { name: "TypeScript", icon: SiTypescript, color: "#3178C6" },
      { name: "JavaScript", icon: SiJavascript, color: "#F7DF1E" },
      { name: "Tailwind CSS", icon: SiTailwindcss, color: "#38BDF8" },
      { name: "Vite", icon: SiVite, color: "#FFC018" },
      { name: "Redux", icon: SiRedux, color: "#764ABC" },
      { name: "Framer Motion", icon: SiFramer, color: "#E21EFF" },
    ],
  },
  {
    title: "Backend",
    skills: [
      { name: "Node.js", icon: SiNodedotjs, color: "#5FA04E" },
      { name: "Express", icon: SiExpress },
      { name: "NestJS", icon: SiNestjs, color: "#E0234E" },
      { name: "FastAPI", icon: SiFastapi, color: "#009688" },
      { name: "GraphQL", icon: SiGraphql, color: "#E10098" },
      { name: "Prisma", icon: SiPrisma, color: "#2D3748" },
    ],
  },
  {
    title: "Database",
    skills: [
      { name: "PostgreSQL", icon: SiPostgresql, color: "#4169E1" },
      { name: "MySQL", icon: SiMysql, color: "#4479A1" },
      { name: "MongoDB", icon: SiMongodb, color: "#47A248" },
      { name: "Redis", icon: SiRedis, color: "#FF4438" },
      { name: "SQLite", icon: SiSqlite, color: "#0F80CC" },
    ],
  },
  {
    title: "Cloud",
    skills: [
      { name: "AWS", icon: Cloud, color: "#FF9900" },
      { name: "Google Cloud", icon: SiGooglecloud, color: "#4285F4" },
      { name: "Firebase", icon: SiFirebase, color: "#DD2C00" },
      { name: "Supabase", icon: SiSupabase, color: "#3ECF8E" },
      { name: "Vercel", icon: SiVercel },
      { name: "Railway", icon: SiRailway },
    ],
  },
  {
    title: "DevOps",
    skills: [
      { name: "Docker", icon: SiDocker, color: "#2496ED" },
      { name: "Kubernetes", icon: SiKubernetes, color: "#326CE5" },
      { name: "GitHub Actions", icon: SiGithubactions, color: "#2088FF" },
      { name: "Terraform", icon: SiTerraform, color: "#844FBA" },
      { name: "Nginx", icon: SiNginx, color: "#009639" },
    ],
  },
  {
    title: "AI",
    skills: [
      { name: "OpenAI", icon: BrainCircuit, color: "#10A37F" },
      { name: "TensorFlow", icon: SiTensorflow, color: "#FF6F00" },
      { name: "PyTorch", icon: SiPytorch, color: "#EE4C2C" },
      { name: "LangChain", icon: SiLangchain, color: "#1C3C3C" },
      { name: "Hugging Face", icon: SiHuggingface, color: "#FFD21E" },
    ],
  },
  {
    title: "Languages",
    skills: [
      { name: "Python", icon: SiPython, color: "#3776AB" },
      { name: "Go", icon: SiGo, color: "#00ADD8" },
      { name: "Rust", icon: SiRust, color: "#000000" },
      { name: "C++", icon: SiCplusplus, color: "#00599C" },
      { name: "PHP", icon: SiPhp, color: "#777BB4" },
      { name: "Bash", icon: SiGnubash, color: "#4EAA25" },
    ],
  },
  {
    title: "Tools",
    skills: [
      { name: "Git", icon: SiGit, color: "#F05032" },
      { name: "Linux", icon: SiLinux, color: "#FCC624" },
      { name: "Postman", icon: SiPostman, color: "#FF6C37" },
      { name: "Figma", icon: SiFigma, color: "#F24E1E" },
      { name: "Vim", icon: SiVim, color: "#019733" },
      { name: "Notion", icon: SiNotion, color: "#FFFFFF" },
    ],
  },
];
