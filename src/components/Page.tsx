import Head from "next/head";
import { type ReactNode } from "react";

type PageProps = {
  title: string;
  description: string;
  children: ReactNode;
  /** Column width. Defaults to the 560px homepage column. */
  wide?: boolean;
  /** Site path for the canonical link. Set on pages meant to be shared. */
  path?: string;
  /** Path to an image for link previews. */
  image?: string;
};

const SITE_URL = "https://lucagg.com";

/** Shared shell: white page, fluid top padding, centered column. */
export const Page = ({ title, description, children, wide, path, image }: PageProps) => {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
        {path && <link rel="canonical" href={`${SITE_URL}${path}`} />}
        {path && <meta property="og:url" content={`${SITE_URL}${path}`} />}
        {image && <meta property="og:image" content={`${SITE_URL}${image}`} />}
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <div className="min-h-screen bg-white px-6 pb-24 pt-[clamp(44px,8vw,92px)] font-sans text-ink">
        <div className={`mx-auto ${wide ? "max-w-[680px]" : "max-w-[560px]"}`}>
          {children}
        </div>
      </div>
    </>
  );
};
