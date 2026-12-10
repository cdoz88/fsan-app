import "./globals.css";
import { headers } from "next/headers";
import AuthProvider from "../components/AuthProvider";
import { LeagueProvider } from "../context/LeagueContext";
import Script from "next/script";

export const metadata = {
  title: "FSAN",
  description: "Win your league with real-time advice.",
  icons: {
    icon: "https://admin.fsan.com/wp-content/uploads/2025/05/App-Icons-Border.webp",
  },
};

export default async function RootLayout({ children }) {
  const headersList = await headers();
  const host = (headersList.get("host") || "").split(":")[0].toLowerCase();

  // Block cookie banner & extra scripts on the TV Draft Board subdomain
  const isDraftBoardSubdomain =
    host === "board.draftnightout.com" ||
    host === "www.board.draftnightout.com";

  // Scope ClickRank SEO script to the main FSAN domain
  const isMainFsanDomain =
    host === "fsan.com" ||
    host === "www.fsan.com";

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* 1. ClickRank SEO Script (Server-rendered for instant crawler verification) */}
        {isMainFsanDomain && (
          <script
            id="clickrank-ai"
            dangerouslySetInnerHTML={{
              __html: `
                var clickRankAi = document.createElement("script");
                clickRankAi.src = "https://js.clickrank.ai/seo/ee24c565-a95f-4451-b23f-cd862984be7b/script?" + new Date().getTime();
                clickRankAi.async = true;
                document.head.appendChild(clickRankAi);
              `,
            }}
          />
        )}

        {/* 2. GetTerms CMP Cookie Banner (Blocked on board.draftnightout.com) */}
        {!isDraftBoardSubdomain && (
          <>
            <link
              rel="preload"
              href="https://gettermscmp.com/cookie-consent/blocker/93026241-b406-4893-89b5-fc79b921911f/en-us?auto=true"
              as="script"
            />
            <script
              type="text/javascript"
              src="https://gettermscmp.com/cookie-consent/blocker/93026241-b406-4893-89b5-fc79b921911f/en-us?auto=true"
            />
            <script
              async
              type="text/javascript"
              src="https://gettermscmp.com/cookie-consent/widget/93026241-b406-4893-89b5-fc79b921911f/en-us?auto=true"
            />
          </>
        )}
      </head>

      <body className="bg-[#121212] text-gray-200 antialiased">
        <AuthProvider>
          <LeagueProvider>
            {children}
          </LeagueProvider>
        </AuthProvider>

        {/* Google Analytics Tracking */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-JGTB7799SM"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-JGTB7799SM', {
              page_path: window.location.pathname,
            });
          `}
        </Script>
      </body>
    </html>
  );
}