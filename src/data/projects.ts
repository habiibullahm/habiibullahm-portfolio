import { getCollection, type CollectionEntry } from "astro:content";
import { safeSitePath } from "./site";

export const projectCategories = [
  { id: "all", label: "All", labelId: "Semua" },
  { id: "ai", label: "AI", labelId: "AI" },
  { id: "web", label: "Web", labelId: "Web" },
  { id: "tools", label: "Tools", labelId: "Alat" },
] as const;

/** How many projects the unfiltered homepage "All" view shows per breakpoint. */
export const homeLimit = { desktop: 6, mobile: 3 } as const;

export async function getProjects() {
  return (await getCollection("projects", ({ data }) => !data.draft)).sort((a, b) => a.data.order - b.data.order);
}

/** Lead case studies shown on the night studio Main Screen panel and /plain. */
export async function getLeadCaseStudies() {
  return (await getProjects())
    .filter((entry) => entry.data.featuredCaseStudy && entry.data.caseStudy)
    .sort((a, b) => (a.data.featuredRank ?? a.data.order) - (b.data.featuredRank ?? b.data.order));
}

/**
 * Collection identity mark, in priority order: `mark` (an existing app icon or a tight crop of the real logo),
 * the project's real logo (`image`), then a plain monogram of its title. Never a generated or invented logo.
 */
export function getProjectMark({ title, image, mark }: CollectionEntry<"projects">["data"]) {
  const source = mark ?? image;
  const logo = source ? safeSitePath(source) : null;
  return logo ? { logo, monogram: null } : { logo: null, monogram: title.charAt(0).toUpperCase() };
}
