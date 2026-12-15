// Crawlers and headless browsers (Googlebot rendering the app, link checkers,
// test runs against Vercel preview URLs) used to get a silent guest sign-in on
// every visit. Each one became an anonymous Supabase user that never wrote a
// thing, which filled auth.users with junk and made the guest funnel numbers
// meaningless (Dec 2026: most "guests" were Googlebot or HeadlessChrome).
// Such visitors now see the auth screen instead; a real person can still press
// "Continue as guest". Local hosts are exempt so Playwright e2e keeps working.
const AUTOMATED_UA = /bot\/|compatible;[^)]*bot|crawl|spider|slurp|headlesschrome|lighthouse|chrome-lighthouse|pagespeed|gtmetrix|phantomjs|puppeteer|playwright|prerender|python-requests|curl\/|wget\//i;

export function isAutomatedVisitor(userAgent: string, hostname: string): boolean {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname)) return false;
  return AUTOMATED_UA.test(userAgent || "");
}
