import LegalPage from "@/app/components/LegalPage";

export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="11 December 2026">
      <p>By using this app you agree to the following.</p>

      <h2>What the app does</h2>
      <p>It collects public job postings from the career sites you choose and helps you draft a CV and cover letter
        for a role using an AI model. It does not apply to jobs for you and it does not guarantee any outcome.</p>

      <h2>Your responsibility</h2>
      <ul>
        <li>Check every CV and letter before you send it. AI output can be wrong. The app tries not to invent
          experience, but you are responsible for what you submit.</li>
        <li>Only enter your own details and your own API key.</li>
        <li>AI usage is billed to your own Anthropic account. Set a spending limit there.</li>
        <li>Do not use the app to harm others, to overload career sites, or to bypass the limits on how often actions
          can be run.</li>
      </ul>

      <h2>Job data</h2>
      <p>Postings belong to their employers and are shown only so you can find and open the original listing. They may
        be out of date or removed. Always confirm on the employer's own site.</p>

      <h2>Availability</h2>
      <p>The app is provided as is, without warranty. We may change or stop it, and we may suspend accounts that abuse
        it. To the extent the law allows, we are not liable for lost opportunities or indirect losses.</p>

      <h2>Privacy</h2>
      <p>See the <a href="/privacy">Privacy page</a> for what is stored and who receives it.</p>
    </LegalPage>
  );
}
