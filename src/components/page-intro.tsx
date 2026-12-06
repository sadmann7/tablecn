import { MARKDOWN_PAGES } from "@/lib/markdown-pages";

interface PageIntroProps {
  pathname: string;
}

export function PageIntro({ pathname }: PageIntroProps) {
  const page = MARKDOWN_PAGES[pathname];
  if (!page) return null;

  return (
    <div className="sr-only">
      <h1>{page.title}</h1>
      <p>{page.description}</p>
      {page.intro.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  );
}
