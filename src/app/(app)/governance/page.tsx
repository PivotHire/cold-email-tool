import { GovernanceWorkbench } from "@/components/governance-workbench";

export default function GovernancePage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Agent Governance</h1>
        <p className="mt-1 text-sm text-gray-500">
          Review candidate outreach approvals, replay audit events, and export evidence reports.
        </p>
      </div>

      <GovernanceWorkbench />
    </div>
  );
}
