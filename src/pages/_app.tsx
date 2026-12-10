import { type AppType } from "next/dist/shared/lib/utils";
import dynamic from "next/dynamic";
import { JetBrains_Mono } from "next/font/google";

import { usePageShift } from "~/components/page-shift";
import "~/styles/globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-mono",
  display: "swap",
});

// The dog does not come in until a few seconds after the page has loaded,
// so her code is fetched on its own and the page does not wait for it.
const Dachshund = dynamic(
  () => import("~/components/Dachshund").then((m) => m.Dachshund),
  { ssr: false },
);

const MyApp: AppType = ({ Component, pageProps }) => {
  usePageShift();
  return (
    <div className={`${jetbrainsMono.variable} font-sans`}>
      <div className="page-shift">
        <Component {...pageProps} />
      </div>
      <Dachshund />
    </div>
  );
};

export default MyApp;
