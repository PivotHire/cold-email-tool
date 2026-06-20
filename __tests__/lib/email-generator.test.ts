import { describe, it, expect } from "vitest";
import { assemblePrompt } from "@/lib/email-generator";

const baseContact = {
  name: "Jane Doe",
  email: "jane@acme.com",
  company: "Acme",
  title: "VP Engineering",
  industry: "SaaS",
  companyInfo: null,
};

describe("assemblePrompt", () => {
  it("instructs the model not to add a sign-off/signature (prevents duplicate footer)", () => {
    const { user } = assemblePrompt({
      baseTemplate: "Write a cold email.",
      contact: baseContact,
    });

    // The app appends the sender signature after the body in wrapBodyInHtml,
    // so the generated body must not contain its own closing — otherwise the
    // footer renders twice. See EVO-75.
    expect(user.toLowerCase()).toContain("do not include any sign-off");
    expect(user.toLowerCase()).toContain("appended automatically");
  });

  it("still asks for JSON output with subject and body", () => {
    const { user } = assemblePrompt({
      baseTemplate: "Write a cold email.",
      contact: baseContact,
    });
    expect(user).toContain('"subject"');
    expect(user).toContain('"body"');
  });
});
