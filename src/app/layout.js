import "./globals.css";
import { headers } from "next/headers";
import AuthProvider from "../components/AuthProvider";
import { LeagueProvider } from "../context/LeagueContext";
import Script from "next/script";

// Default GA4 Measurement IDs (can be overridden via Vercel Environment Variables)
const FSAN_GA_ID = process.env.NEXT_PUBLIC_GA_ID_FSAN || "G-JGTB7799SM";
const DNO_GA_ID = process.env.NEXT_PUBLIC_GA_ID_DNO || "G-LPDFPKKJXZ";

// Strict format validation to prevent inline script injection
const VALID_GA_ID_PATTERN = /^G-[A-Z0-9]+$/;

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

  // Scope DNO Analytics to draftnightout.com and board.draftnightout.com
  const isDnoDomain =
    host === "draftnightout.com" ||
    host === "www.draftnightout.com" ||
    isDraftBoardSubdomain;

  // Scope ClickRank SEO & FSAN Analytics to the main FSAN domain (includes fsan.com/dno-welcome)
  const isMainFsanDomain =
    host === "fsan.com" ||
    host === "www.fsan.com";

  // Select the active GA4 Measurement ID based on domain (skips localhost & *.vercel.app previews)
  const candidateGaId = isDnoDomain
    ? DNO_GA_ID
    : isMainFsanDomain
      ? FSAN_GA_ID
      : null;

  const activeGaId =
    candidateGaId && VALID_GA_ID_PATTERN.test(candidateGaId) ? candidateGaId : null;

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

        {/* Domain-Scoped Google Analytics Tracking (FSAN vs. Draft Night Out) */}
        {activeGaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${activeGaId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){window.dataLayer.push(arguments);}
                gtag('js', new Date());

                // Redact sensitive password-reset tokens (?key=...&login=...) from GA4 URLs
                var isSensitiveAuthRoute = window.location.pathname.indexOf('reset-password') !== -1;
                var safePageLocation = isSensitiveAuthRoute
                  ? (window.location.origin + window.location.pathname)
                  : window.location.href;

                gtag('config', '${activeGaId}', {
                  page_location: safePageLocation,
                  page_path: window.location.pathname,
                });
              `}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}