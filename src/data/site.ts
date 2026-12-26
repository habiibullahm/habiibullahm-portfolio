export const site = {
  name: "Muhammad Habiibullah",
  initials: "MH",
  eyebrow: "AI & FULL-STACK ENGINEER · JAKARTA, INDONESIA",
  statement: "AI & Full-Stack Engineer",
  tagline: "I build production full-stack applications and grounded AI systems, currently open to AI and full-stack roles.",
  summary:
    "I build production-ready web applications and practical AI systems across frontend, backend, databases, RAG, LLM integrations, automation, and deployment.",
  technologies: "TypeScript · React · Node.js · PostgreSQL · Spring Boot · RAG · LLMs",
  about: {
    lead: "Product-minded engineering, from application architecture to applied AI.",
    paragraphs: [
      "I'm Habib, a Jakarta-based engineer with a Business Management degree (GPA 3.61) and a practical, product-minded approach to software. I enjoy working out what a product needs and building the systems behind it.",
      "At PT. Dans Multi Pro, I work as a Full-Stack Developer building enterprise applications for telecommunications clients across Java and Spring Boot services, PostgreSQL, and React and React Native apps.",
      "Outside my day job, I build and run independent products and applied AI systems: grounded assistants that cite official sources, a podcast notebook that summarizes real transcripts, and shared infrastructure under Nibie.",
    ],
  },
  email: "mr.habiibullahm@gmail.com",
  cvUrl: "/Muhammad_Habiibullah_CV.pdf",
  workWithMeUrl: "/work-with-me",
  socials: {
    github: "https://github.com/habiibullahm",
    linkedin: "https://www.linkedin.com/in/muhammad-habibullah/",
  },
  seo: {
    title: "Muhammad Habiibullah · AI & Full-Stack Engineer",
    titleId: "Muhammad Habiibullah · Insinyur AI & Full-Stack",
    description:
      "AI & Full-Stack Engineer building production web applications, RAG systems, AI assistants, automation, and backend systems.",
    descriptionId:
      "Insinyur AI dan full-stack. Membangun aplikasi web, sistem RAG, asisten AI, otomasi, dan backend.",
  },
  contactBlurb:
    "Currently a Full-Stack Engineer at PT. Dans Multi Pro and open to AI and full-stack engineering roles.",
} as const;

export const nav = [
  { id: "projects", label: "Projects", short: "Projects", href: "#projects" },
  { id: "experience", label: "Experience", short: "Experience", href: "#experience" },
  { id: "lab", label: "Lab", short: "Lab", href: "#lab" },
  { id: "about", label: "About", short: "About", href: "#about" },
] as const;

export const focusAreas = [
  {
    title: "Product Engineering",
    blurb:
      "React, TypeScript, responsive web applications, and progressive web apps.",
  },
  {
    title: "Applied AI",
    blurb:
      "RAG, LLM integrations, embeddings, grounded AI assistants, prompt design, evaluation, and guardrails.",
  },
  {
    title: "Backend & APIs",
    blurb:
      "Node.js, Java, Spring Boot, REST APIs, authentication, and API design.",
  },
  {
    title: "Data & Platforms",
    blurb:
      "PostgreSQL, Prisma, Redis, Docker, and CI/CD.",
  },
  {
    title: "Delivery & Reliability",
    blurb:
      "Vercel, VPS deployments, testing, production debugging, and reliable releases.",
  },
] as const;

export const contributions = [
  {
    title: "Freshdesk Ticket Summary Actions",
    org: "PipedreamHQ (OSS)",
    outcome:
      "Merged PR #20969: Freshdesk Ticket Summary actions on Pipedream (11k+ ★ open-source repo).",
    href: "https://github.com/PipedreamHQ/pipedream/pull/20969",
    repo: "https://github.com/PipedreamHQ/pipedream",
  },
] as const;

export const education = [
  {
    label: "Bachelor",
    title: "Business Management · GPA 3.61",
    org: "University of Informatics and Business Indonesia",
  },
] as const;

export const experience = [
  {
    role: "Full-Stack Engineer",
    company: "PT. Dans Multi Pro, Jakarta",
    years: "Apr 2024 - Present",
    summary: "Building Java and Spring Boot services with React and React Native applications for telecommunications clients.",
    stack: [
      "Java",
      "Spring Boot",
      "PostgreSQL",
      "JWT/RBAC",
      "React",
      "React Native",
    ],
    win: "Built Spring Boot APIs (JWT/RBAC, PostgreSQL) and React and React Native applications for telecommunications clients, including backend recommendation support for a virtual assistant.",
  },
] as const;

export const nibieProducts = [
  {
    id: "nibie-ai",
    name: "Nibie AI",
    type: "AI workspace · Side product",
    summary:
      "A persistent AI chat workspace I built and run independently. Sign in, pick a response mode (Fast, Balanced, or Reasoning), and return to saved conversation history stored with owner-scoped PostgreSQL row-level security.",
    stack: ["Next.js", "TypeScript", "Supabase Auth", "PostgreSQL", "Drizzle"],
    image: "/images/projects/nibie-welcome-preview.png",
    imageWidth: 1024,
    imageHeight: 583,
    imageAlt: "Nibie AI welcome screen with suggested prompts and Balanced response mode",
    caseStudyHref: "/projects/nibie",
    liveHref: "https://nibie-ai.vercel.app",
    repoHref: "https://github.com/habiibullahm/nibie-code",
  },
  {
    id: "nibierouter",
    name: "NibieRouter",
    type: "Model gateway · Side infrastructure",
    summary:
      "An OpenAI-compatible multi-provider model gateway and credit-wallet setup I run as independent side infrastructure for my tools and experiments. Documented in the lab notes alongside its real setup limits.",
    stack: ["OpenAI-compatible API", "SumoPod", "Credit wallet", "Cloudflare DNS"],
    caseStudyHref: "/lab/nibierouter-setup",
    liveHref: null,
    repoHref: null,
  },
] as const;

/** Allow only https/mailto for external destinations (OWASP A03). */
export function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "mailto:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Site-relative asset paths only (blocks protocol-relative //… URLs). */
export function safeSitePath(path: string): string | null {
  if (path.startsWith("/") && !path.startsWith("//")) {
    return path;
  }
  return null;
}
