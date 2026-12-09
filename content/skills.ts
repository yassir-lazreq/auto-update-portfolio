import {
  SiTensorflow,
  SiKeras,
  SiPytorch,
  SiScikitlearn,
  SiOpencv,
  SiHuggingface,
  SiMlflow,
  SiPandas,
  SiNumpy,
  SiJupyter,
  SiStreamlit,
  SiApacheairflow,
  SiPython,
  SiGo,
  SiC,
  SiOpenjdk,
  SiJavascript,
  SiTypescript,
  SiPhp,
  SiNextdotjs,
  SiReact,
  SiTailwindcss,
  SiLaravel,
  SiLivewire,
  SiFastapi,
  SiSpringboot,
  SiMongodb,
  SiMysql,
  SiDocker,
  SiGit,
  SiGithub,
  SiLinux,
  SiFigma,
} from "react-icons/si";
import {
  Database,
  Workflow,
  Brush,
  ChartLine,
  ChartScatter,
  ScanEye,
  MessageSquareText,
  Waypoints,
  FileArchive,
  Webhook,
} from "lucide-react";
import type { IconType } from "react-icons";
import type { LucideIcon } from "lucide-react";

export type SkillCategory = {
  title: string;
  /** English label for the category (title stays the default/French label). */
  titleEn?: string;
  skills: { name: string; icon: IconType | LucideIcon; color?: string }[];
};

export const skillCategories: SkillCategory[] = [
  {
    title: "IA & Deep Learning",
    titleEn: "AI & Deep Learning",
    skills: [
      { name: "TensorFlow", icon: SiTensorflow, color: "#FF6F00" },
      { name: "Keras", icon: SiKeras, color: "#D00000" },
      { name: "PyTorch", icon: SiPytorch, color: "#EE4C2C" },
      { name: "scikit-learn", icon: SiScikitlearn, color: "#F7931E" },
      { name: "OpenCV", icon: SiOpencv, color: "#5C3EE8" },
      { name: "Hugging Face", icon: SiHuggingface, color: "#FFD21E" },
      { name: "MLflow", icon: SiMlflow, color: "#0194E2" },
      { name: "Computer Vision", icon: ScanEye, color: "#22D3EE" },
      { name: "NLP", icon: MessageSquareText, color: "#A78BFA" },
    ],
  },
  {
    title: "Données & Visualisation",
    titleEn: "Data & Visualization",
    skills: [
      { name: "pandas", icon: SiPandas, color: "#150458" },
      { name: "NumPy", icon: SiNumpy, color: "#013243" },
      { name: "Matplotlib", icon: ChartLine, color: "#11557C" },
      { name: "Seaborn", icon: ChartScatter, color: "#4C72B0" },
      { name: "Jupyter", icon: SiJupyter, color: "#F37626" },
      { name: "Streamlit", icon: SiStreamlit, color: "#FF4B4B" },
      { name: "Apache Airflow", icon: SiApacheairflow, color: "#017CEE" },
      { name: "ETL / Pipelines", icon: Waypoints, color: "#F59E0B" },
      { name: "Parquet", icon: FileArchive, color: "#3B82F6" },
    ],
  },
  {
    title: "Langages",
    titleEn: "Languages",
    skills: [
      { name: "Python", icon: SiPython, color: "#3776AB" },
      { name: "Go", icon: SiGo, color: "#00ADD8" },
      { name: "C", icon: SiC, color: "#A8B9CC" },
      { name: "Java", icon: SiOpenjdk, color: "#ED8B00" },
      { name: "JavaScript", icon: SiJavascript, color: "#F7DF1E" },
      { name: "TypeScript", icon: SiTypescript, color: "#3178C6" },
      { name: "PHP", icon: SiPhp, color: "#777BB4" },
      { name: "SQL", icon: Database, color: "#4479A1" },
    ],
  },
  {
    title: "Web & Frameworks",
    titleEn: "Web & Frameworks",
    skills: [
      { name: "Next.js", icon: SiNextdotjs },
      { name: "React", icon: SiReact, color: "#61DAFB" },
      { name: "Tailwind CSS", icon: SiTailwindcss, color: "#38BDF8" },
      { name: "Laravel", icon: SiLaravel, color: "#FF2D20" },
      { name: "Livewire", icon: SiLivewire, color: "#FB70A9" },
    ],
  },
  {
    title: "Backend & Bases de données",
    titleEn: "Backend & Databases",
    skills: [
      { name: "FastAPI", icon: SiFastapi, color: "#009688" },
      { name: "Spring Boot", icon: SiSpringboot, color: "#6DB33F" },
      { name: "REST APIs", icon: Webhook, color: "#10B981" },
      { name: "MongoDB", icon: SiMongodb, color: "#47A248" },
      { name: "MySQL", icon: SiMysql, color: "#4479A1" },
    ],
  },
  {
    title: "DevOps & Outils",
    titleEn: "DevOps & Tools",
    skills: [
      { name: "Docker", icon: SiDocker, color: "#2496ED" },
      { name: "Git", icon: SiGit, color: "#F05032" },
      { name: "GitHub", icon: SiGithub },
      { name: "Linux", icon: SiLinux, color: "#FCC624" },
    ],
  },
  {
    title: "Design",
    titleEn: "Design",
    skills: [
      { name: "Figma", icon: SiFigma, color: "#F24E1E" },
      { name: "UML", icon: Workflow, color: "#A78BFA" },
      { name: "Photoshop", icon: Brush, color: "#31A8FF" },
    ],
  },
];
