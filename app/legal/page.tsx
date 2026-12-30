import { ORG } from '@/lib/config';

export const metadata = { title: 'Legal & Policies | SIGMA Society' };

export default function Legal() {
  return (
    <div className="wrap section legal narrow">
      <h1 className="page-title">Legal &amp; Policies</h1>
      <p className="muted">Last updated: 2026. These policies apply to the official {ORG.short} website and membership registration.</p>

      <section id="privacy" className="legal-sec">
        <h2>Privacy Policy</h2>
        <p>{ORG.short} respects your privacy and handles personal information in accordance with the Data Privacy Act of 2012 (Republic Act No. 10173) and its implementing rules.</p>
        <h3>Information we collect</h3>
        <p>When you register as a member, we may collect your full name, student ID number, gender, program/course, year level, section, mobile number, email address, and photo.</p>
        <h3>How we use it</h3>
        <p>Your information is used for organization purposes only: maintaining membership records, generating your member ID, verifying membership, and communicating organization activities, events, and announcements.</p>
        <h3>Storage and protection</h3>
        <p>Information is stored in a secured database. Access is limited to authorized {ORG.short} officers and the organization adviser. We take reasonable measures to protect your data from unauthorized access, disclosure, or misuse.</p>
        <h3>Sharing</h3>
        <p>We do not sell or rent your personal information. We do not share it with outside parties except when required by law, by the university/school, or with your consent.</p>
        <h3>Your rights</h3>
        <p>You may request access to, correction of, or deletion of your personal information, or withdraw your consent, by contacting the {ORG.short} officers or adviser. Requests are subject to applicable school and legal requirements.</p>
      </section>

      <section id="terms" className="legal-sec">
        <h2>Terms &amp; Conditions</h2>
        <p>By using this website or submitting a membership form, you agree to these terms.</p>
        <h3>Use of the website</h3>
        <p>This website is provided for information about {ORG.short} and for official membership registration. You agree to use it only for lawful purposes and not to misuse, disrupt, or attempt unauthorized access to the site or its data.</p>
        <h3>Accurate information</h3>
        <p>You are responsible for providing accurate and complete information when registering. Submission of false information or impersonation may result in removal of the registration.</p>
        <h3>Membership</h3>
        <p>Submitting the form records your membership details with {ORG.short}. Membership status, benefits, and participation are subject to the organization&apos;s and school&apos;s rules and policies.</p>
        <h3>Changes</h3>
        <p>{ORG.short} may update website content, registration availability, or these terms at any time. Continued use of the site means you accept the updated terms.</p>
      </section>

      <section id="disclaimer" className="legal-sec">
        <h2>Disclaimer</h2>
        <p>The information on this website is provided for general information and organization purposes. While {ORG.short} aims to keep information accurate and up to date, we make no warranties or guarantees of completeness, accuracy, or availability.</p>
        <p>Event details, schedules, and announcements may change without prior notice. Links to external sites (such as social media) are provided for convenience; {ORG.short} is not responsible for their content or practices.</p>
        <p>This website is not an official university-wide system unless stated otherwise. For official school matters, refer to the appropriate university offices.</p>
      </section>

      <section id="cookies" className="legal-sec">
        <h2>Cookies &amp; Local Storage</h2>
        <p>This site uses minimal browser storage to work properly:</p>
        <ul>
          <li><b>Local storage:</b> saves your theme preference (light/dark) on your device.</li>
          <li><b>Essential session data:</b> if an admin signs in, authentication/session cookies or tokens may be used to keep the admin session secure.</li>
        </ul>
        <p>We do not use advertising cookies. You can clear site data in your browser settings, but some features may not work as expected.</p>
      </section>

      <section className="legal-sec">
        <h2>Contact</h2>
        <p>For privacy requests, concerns, or questions about these policies, please contact the {ORG.short} officers or the organization adviser.</p>
      </section>
    </div>
  );
}
