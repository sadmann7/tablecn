import { MARKDOWN_PAGES } from "@/lib/markdown-pages";
import { GITHUB_URL, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

const AUTHOR = {
  "@type": "Person",
  name: "sadmann7",
  url: "https://www.sadmn.com",
  description:
    "Creator of tablecn and Dice UI, open source React components built on shadcn/ui.",
  sameAs: ["https://github.com/sadmann7", "https://x.com/sadmann17"],
};

const WEBSITE = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  description: SITE_DESCRIPTION,
  inLanguage: "en",
  publisher: AUTHOR,
};

export function getJsonLd(pathname: string) {
  const sourceCode = getSourceCode(pathname);
  const graph = pathname === "/" ? [WEBSITE, sourceCode] : [sourceCode];

  return {
    "@context": "https://schema.org",
    "@graph": graph.filter(Boolean),
  };
}

function getSourceCode(pathname: string) {
  const page = MARKDOWN_PAGES[pathname];
  if (!page) return null;

  const isGrid = pathname.startsWith("/data-grid");

  return {
    "@type": "SoftwareSourceCode",
    name: `${SITE_NAME} ${isGrid ? "Data Grid" : "Data Table"}`,
    headline: page.title,
    description: page.description,
    url: `${SITE_URL}${pathname}`,
    codeRepository: GITHUB_URL,
    programmingLanguage: "TypeScript",
    license: "https://opensource.org/licenses/MIT",
    author: AUTHOR,
    isPartOf: { "@id": WEBSITE["@id"] },
  };
}
