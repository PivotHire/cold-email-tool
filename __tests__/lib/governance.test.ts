import { describe, expect, it } from "vitest";
import { buildEvidenceReportMarkdown, governanceFixture } from "@/lib/governance";

describe("buildEvidenceReportMarkdown", () => {
  it("exports the selected candidate outreach run with approval and replay evidence", () => {
    const report = buildEvidenceReportMarkdown(
      governanceFixture,
      "run_recruiting_outreach_1048"
    );

    expect(report).toContain("Candidate Outreach Evidence Report");
    expect(report).toContain("Candidate C-1048");
    expect(report).toContain("send_candidate_email");
    expect(report).toContain("candidate-outreach-send-v1.0.0");
    expect(report).toContain("Candidate hash: sha256:");
    expect(report).toContain("Body hash: sha256:");
    expect(report).toContain("Approval token expiry: 2026-06-30T05:51:18.000Z");
    expect(report).toContain("Untrusted Candidate Content");
    expect(report).toContain("Approval required");
    expect(report).not.toContain("Maya Patel");
    expect(report).not.toContain("maya.patel@example.com");
    expect(report).not.toContain("NimbleCRM");
  });

  it("returns a safe empty report when the run id is unknown", () => {
    const report = buildEvidenceReportMarkdown(governanceFixture, "missing-run");

    expect(report).toContain("No approval request was found");
  });
});
