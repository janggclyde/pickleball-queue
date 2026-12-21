import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy & Advertising Disclosure – Pickleball Queue Generator",
  description:
    "How Pickleball Queue Generator handles session storage, cookies, direct sponsor banners, and Google AdSense advertising.",
};

export default function PrivacyPolicyPage() {
  const contactEmail = process.env.NEXT_PUBLIC_SPONSOR_CONTACT_EMAIL?.trim();

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <header className="relative bg-gradient-to-br from-[#244421] via-[#3e6b39] to-[#2c5228] text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-[#254621] overflow-hidden">
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-[#e2f13c]/15 blur-3xl pointer-events-none" />
        <div className="relative space-y-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e2f13c]" />
            Back to Queue Generator
          </Link>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#e2f13c] text-[#3e6b39] flex items-center justify-center shadow-sm shrink-0">
              <ShieldCheck className="w-6 h-6" strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                Privacy Policy
              </h1>
              <p className="text-xs text-white/80 font-medium">
                Pickleball Queue Generator &bull; Effective December 2026
              </p>
            </div>
          </div>
        </div>
      </header>

      <article className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200 card-shadow space-y-6 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">
            1. Information We Store
          </h2>
          <p>
            Pickleball Queue Generator is designed to work with minimal personal
            data:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Guest Sessions:</strong> Player names, courts, and round
              history are saved in your browser&apos;s local storage and, when
              you share a live QR link, synced to our database using a random
              anonymous session cookie.
            </li>
            <li>
              <strong>Organization Accounts (Optional):</strong> If you register
              a club or organization, we store your club name, email address,
              securely hashed password, player roster names, match statistics,
              and any player avatars you choose to upload.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">
            2. Direct Sponsor Banners
          </h2>
          <p>
            To keep Pickleball Queue Generator free for players and organizers,
            we display paid banner ads from pickleball clubs, paddle brands,
            tournaments, and local sponsors on guest views and public QR-shared
            session pages.
          </p>
          <p>
            For direct sponsors, we record only aggregate, non-personal banner
            impression counts and click counts so sponsors can measure campaign
            performance. Clicking a sponsor banner opens the sponsor&apos;s
            external website, which is governed by that sponsor&apos;s own
            privacy policy.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">
            3. Google AdSense &amp; Third-Party Cookies
          </h2>
          <p>
            When no direct sponsor banner is active in an ad slot, we may serve
            fallback advertisements through <strong>Google AdSense</strong>.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Third-party vendors, including Google, use cookies to serve ads
              based on a user&apos;s prior visits to this website or other
              websites on the internet.
            </li>
            <li>
              Google&apos;s use of advertising cookies enables it and its
              partners to serve ads to you based on your visit to this site
              and/or other sites on the internet.
            </li>
            <li>
              You may opt out of personalized advertising at any time by
              visiting{" "}
              <a
                href="https://www.google.com/settings/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#3e6b39] underline hover:text-[#254621]"
              >
                Google Ads Settings
              </a>{" "}
              or{" "}
              <a
                href="https://www.aboutads.info/choices/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#3e6b39] underline hover:text-[#254621]"
              >
                www.aboutads.info
              </a>
              .
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">
            4. Essential Cookies
          </h2>
          <p>
            We use strictly necessary HTTP-only cookies to keep signed-in
            Organization sessions active and to maintain anonymous guest share
            links. Signed-in Organizations do not see banner ads inside the main
            queue workspace.
          </p>
        </section>

        <section className="bg-[#f0f4f0] border border-[#3e6b39]/20 rounded-2xl p-4 space-y-1.5">
          <h2 className="text-sm font-black text-[#3e6b39] uppercase tracking-wider">
            Questions or Sponsorship Inquiries
          </h2>
          <p className="text-xs sm:text-sm text-slate-700">
            If you have questions about this privacy policy, want to request
            deletion of an Organization account, or are interested in sponsoring
            a banner placement on Pickleball Queue Generator
            {contactEmail ? (
              <>
                , reach out at{" "}
                <a
                  href={`mailto:${contactEmail}`}
                  className="font-bold text-[#3e6b39] underline"
                >
                  {contactEmail}
                </a>
                .
              </>
            ) : (
              ", please contact the site administrator."
            )}
          </p>
        </section>
      </article>
    </main>
  );
}
