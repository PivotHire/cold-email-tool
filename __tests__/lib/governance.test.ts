import { describe, expect, it } from "vitest";
import { buildEvidenceReportMarkdown, governanceFixture } from "@/lib/governance";

describe("buildEvidenceReportMarkdown", () => {
  it("exports the selected candidate outreach run with approval and replay evidence", () => {
    const report = buildEvidenceReportMarkdown(
      governanceFixture,
      "run_recruiting_outreach_1048"
    );

    expect(report).toContain("Candidate Outreach Evidence Report");
    expect(report).toContain("Maya Patel");
    expect(report).toContain("send_candidate_email");
    expect(report).toContain("candidate-outreach-send-v1");
    expect(report).toContain("Approval required");
  });

  it("returns a safe empty report when the run id is unknown", () => {
    const report = buildEvidenceReportMarkdown(governanceFixture, "missing-run");

    expect(report).toContain("No approval request was found");
  });
});
