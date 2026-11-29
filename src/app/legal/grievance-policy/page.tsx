import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UniversalBack } from "@/features/legal/UniversalBack";
import { getGrievanceOfficer } from "@/lib/grievance-officer";
import "@/features/legal/legal.css";
import "@/features/static/static.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Grievance Policy",
  description:
    "Getnayi grievance redressal policy under India's IT (Intermediary Guidelines) Rules, 2021 and the Digital Personal Data Protection Act, 2023.",
};

export default async function GrievancePolicyPage() {
  const officer = await getGrievanceOfficer();
  // Fail closed: the publication of a name and a postal address is itself the
  // compliance requirement, so an unfilled officer is a 404, never a page with
  // bracketed placeholders a reviewer could mistake for published policy.
  if (!officer) notFound();

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">Grievance Policy</span>
        </div>
      </header>
      <main className="lg-shell lg-narrow">
        <h1 className="lg-h1">Grievance Policy</h1>
        <p className="lg-sub">
          This policy is published under the Information Technology (Intermediary Guidelines and Digital
          Media Ethics Code) Rules, 2021 and India&apos;s Digital Personal Data Protection Act, 2023. It
          explains how you can raise a grievance about Getnayi&apos;s services or the processing of your
          personal data, and how we will resolve it.
        </p>
        <p className="lg-caption">Effective: November 2026</p>

        <div className="lg-stack">
          <section className="lg-card">
            <h2 className="lg-cardTitle">Grievance Officer</h2>
            <div className="lg-tableWrap">
              <table className="lg-table">
                <tbody>
                  <tr>
                    <td>Name</td>
                    <td>{officer.name}</td>
                  </tr>
                  <tr>
                    <td>Designation</td>
                    <td>Grievance Officer</td>
                  </tr>
                  <tr>
                    <td>Address</td>
                    <td>{officer.address}</td>
                  </tr>
                  <tr>
                    <td>Email</td>
                    <td>
                      <a href={`mailto:${officer.email}`} className="lg-link">
                        {officer.email}
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="lg-caption" style={{ marginTop: 12 }}>
              Please include your account email (if any), a clear description of the grievance, and any
              relevant details or links. Grievances may be submitted in English or any Eighth Schedule
              Indian language.
            </p>
          </section>

          <section className="lg-card">
            <h2 className="lg-cardTitle">Resolution commitment</h2>
            <ul className="lg-list">
              <li>
                <strong>Acknowledgment:</strong> we acknowledge every grievance within{" "}
                <strong>24 hours</strong> of receipt.
              </li>
              <li>
                <strong>Resolution:</strong> we endeavour to resolve routine grievances within{" "}
                <strong>15 days</strong>.
              </li>
              <li>
                <strong>Critical takedowns:</strong> requests to remove unlawful content (for example,
                content that is defamatory, infringing, or harms minors) are acted upon within{" "}
                <strong>72 hours</strong>.
              </li>
            </ul>
          </section>

          <section className="lg-card">
            <h2 className="lg-cardTitle">Escalation to the Data Protection Board of India</h2>
            <p className="lg-cardDesc">
              If you are not satisfied with our response to a privacy or data-related grievance, or if we
              do not respond within the timeframes above, you have the right to file a complaint with the
              Data Protection Board of India, established under the Digital Personal Data Protection Act,
              2023.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
