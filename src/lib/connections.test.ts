// Path: src/lib/connections.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { isConsentPath, isLoopbackHost, isTrustedReturn, lastUsedLabel, returnHost } from "./connections";

describe("the page that asks before an app connects", () => {
  it("recognizes its own address and nothing else", () => {
    expect(isConsentPath("/oauth/consent")).toBe(true);
    expect(isConsentPath("/oauth/consent/")).toBe(true);
    expect(isConsentPath("/")).toBe(false);
    expect(isConsentPath("/oauth/consent/extra")).toBe(false);
  });

  it("shows the host you will be sent to", () => {
    expect(returnHost("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai");
    expect(returnHost("http://localhost:3118/callback")).toBe("localhost:3118");
    expect(returnHost("not a url")).toBe("not a url");
  });

  it("trusts only Claude's own address over https", () => {
    expect(isTrustedReturn("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isTrustedReturn("http://claude.ai/api/mcp/auth_callback")).toBe(false);
    expect(isTrustedReturn("https://claude.ai.example.com/cb")).toBe(false);
    expect(isTrustedReturn("https://evil.example/claude.ai")).toBe(false);
    expect(isTrustedReturn("http://localhost:3118/callback")).toBe(false);
    expect(isTrustedReturn("nonsense")).toBe(false);
  });

  it("knows an address on this computer", () => {
    expect(isLoopbackHost("http://localhost:3118/callback")).toBe(true);
    expect(isLoopbackHost("http://127.0.0.1:9/callback")).toBe(true);
    expect(isLoopbackHost("https://claude.ai/api/mcp/auth_callback")).toBe(false);
  });
});

describe("when an app last read the journal", () => {
  const now = new Date(2026, 11, 22, 9, 0);
  it("says so in plain words", () => {
    expect(lastUsedLabel(null, now)).toBe("Not used yet");
    expect(lastUsedLabel(new Date(2026, 11, 22, 7, 46).toISOString(), now)).toMatch(/^Last read today at 7:46/);
    expect(lastUsedLabel(new Date(2026, 11, 21, 23, 30).toISOString(), now)).toMatch(/^Last read yesterday at 11:30/);
    expect(lastUsedLabel(new Date(2026, 11, 1, 8, 0).toISOString(), now)).toBe("Last read Dec 1, 2026");
  });
});
