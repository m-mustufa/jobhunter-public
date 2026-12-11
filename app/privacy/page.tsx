import LegalPage from "@/app/components/LegalPage";

export const metadata = { title: "Privacy" };

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="11 December 2026">
      <p>
        This app helps you find jobs and tailor a CV and cover letter for them. This page says plainly what it stores
        and who sees it.
        {CONTACT ? (
          <>
            {" "}For any privacy question or request, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
          </>
        ) : null}
      </p>

      <h2>What we store about you</h2>
      <ul>
        <li>Your account (sign-in is handled by Clerk): your email address and user id.</li>
        <li>Your settings: the locations, job titles, fields and employers you follow, and your chosen Claude model.</li>
        <li>Your profile and master CV (text, and a photo if you add one), so tailoring starts from your own details.</li>
        <li>Your Anthropic (Claude) API key, if you add one. It is encrypted before it is saved and is never shown
          again; the screen only shows the last four characters. It is used only to make your own requests to Claude.</li>
        <li>Basic counters used to limit how often an action can be run.</li>
      </ul>
      <p>Your browser also keeps a cache of your lists and tailored CVs on your own device. It is cleared when another
        person signs in on the same browser or when you sign out.</p>

      <h2>What we do not store</h2>
      <ul>
        <li>We do not sell your data and we do not use it for advertising.</li>
        <li>The public job postings we collect are the same for everyone and are not personal data.</li>
      </ul>

      <h2>Who else receives data</h2>
      <ul>
        <li><strong>Anthropic</strong> receives the job text and the parts of your CV needed to tailor it (or to read an
          uploaded resume), using your own API key. Their terms and privacy policy apply to that processing.</li>
        <li><strong>Clerk</strong> handles sign-in. <strong>Neon</strong> hosts the database. <strong>Vercel</strong> hosts the app.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>Remove your Claude key at any time in Settings.</li>
        <li>Delete your account data (settings, profile, key, followed employers) from Settings. It is removed from
          our database immediately.</li>
        <li>{CONTACT ? "Ask for a copy of your data by writing to the address above." : "Ask the operator of this site for a copy of your data."}</li>
      </ul>

      <h2>Security</h2>
      <p>Everything is tied to your account and checked on the server on every request. API keys are encrypted at
        rest. No system is perfectly secure, so keep your Claude key limited with a spending cap in the Anthropic
        Console.</p>
    </LegalPage>
  );
}
