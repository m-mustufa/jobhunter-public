"use client";

import { useState } from "react";
import { buildCVDocument } from "@/lib/cvDocument";
import { fileToDataUrl, resizeImageDataUrl } from "@/lib/image";
import { printReactDocument } from "@/lib/print/printHtml";
import { DEFAULT_CV_TEMPLATE, getCvTemplateComponent } from "@/lib/pdf/cvTemplates";
import { Profile, TailoredCVContent } from "@/lib/types";

const MOCK_PROFILE: Omit<Profile, "photo"> = {
  name: "Jane Doe",
  title: "Operations Manager",
  location: "City, Country",
  email: "jane@example.com",
  phone: "+00 000 000 000",
  links: [],
  cvFormat: "both",
  cvTemplate: DEFAULT_CV_TEMPLATE,
  resumeFile: null,
  summary: "",
  skills: [],
  experience: [],
  education: ["B.Sc. Business Administration, Example University"],
  certifications: [],
  languages: ["English (Fluent)"],
};

const MOCK_TAILORED_CV: TailoredCVContent = {
  summary:
    "Operations manager with ten years of experience leading teams, improving reporting and working with stakeholders across several departments. This is sample text used only to preview the CV layout.",
  skills: ["Team leadership", "Reporting", "Process improvement", "Stakeholder management"],
  experience: [
    {
      company: "Example Company",
      role: "Operations Manager",
      dates: "2018 - Present",
      bullets: [
        "Led a team of eight and set up a weekly reporting routine for senior management.",
        "Reduced turnaround time by redesigning how requests were handled.",
      ],
    },
    {
      company: "Sample Industries",
      role: "Senior Analyst",
      dates: "2014 - 2018",
      bullets: ["Prepared monthly performance reports and tracked corrective actions until closure."],
    },
  ],
  education: ["B.Sc. Business Administration, Example University"],
};

export default function PdfPreviewClient() {
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);

  const profile: Profile = { ...MOCK_PROFILE, photo, cvTemplate: DEFAULT_CV_TEMPLATE };
  const doc = buildCVDocument(profile, MOCK_TAILORED_CV);
  const Template = getCvTemplateComponent(DEFAULT_CV_TEMPLATE);

  async function selectPhoto(file: File) {
    setBusy(true);
    try {
      const raw = await fileToDataUrl(file);
      setPhoto(await resizeImageDataUrl(raw));
    } finally {
      setBusy(false);
    }
  }

  function testPrint() {
    printReactDocument(<Template doc={doc} />, "dev-preview-cv");
  }

  return (
    <main style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#666" }}>
      <div
        style={{
          padding: "10px 16px",
          borderBottom: "1px solid #333",
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: "#fff",
          position: "sticky",
          top: 0,
          zIndex: 1,
        }}
      >
        <strong>CV template dev preview</strong>
        <span style={{ opacity: 0.6, fontSize: 13 }}>
          Mock content — edit lib/pdf/CvHtmlTemplate.tsx and this updates live (plain HTML/CSS, no rebuild-the-PDF-viewer lag).
        </span>
        <label style={{ marginLeft: "auto", cursor: "pointer" }}>
          {busy ? "Uploading…" : "Test photo…"}
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) selectPhoto(f);
              e.target.value = "";
            }}
          />
        </label>
        {photo && <button onClick={() => setPhoto("")}>Clear photo</button>}
        <button onClick={testPrint}>Print test PDF</button>
      </div>
      <div style={{ flex: 1, display: "flex", justifyContent: "center", padding: "24px 0" }}>
        <div style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.35)" }}>
          <Template doc={doc} />
        </div>
      </div>
    </main>
  );
}
