import { describe, expect, it } from "vitest";
import { decideDeployment } from "./policy.mjs";

const deployable = (overrides = {}) => ({
  deployable: true,
  framework: "gradio",
  sdk: "gradio",
  requiresPaidPlan: false,
  blockers: [],
  ...overrides,
});

describe("decideDeployment", () => {
  it("blocks repositories that failed detection", () => {
    const decision = decideDeployment({
      verdict: { deployable: false, blockers: [{ code: "notebook_only", message: "x" }] },
      identity: { name: "u", isPro: true },
    });
    expect(decision.action).toBe("block");
    expect(decision.blockers[0].code).toBe("notebook_only");
  });

  it("deploys a Gradio app on a free account", () => {
    const decision = decideDeployment({
      verdict: deployable(),
      identity: { name: "u", isPro: false },
      zeroGpuUsed: 0,
      zeroGpuBudget: 2,
    });
    expect(decision.action).toBe("deploy");
  });

  it("blocks Docker frameworks on a free account", () => {
    const decision = decideDeployment({
      verdict: deployable({ framework: "streamlit", sdk: "docker", requiresPaidPlan: true }),
      identity: { name: "u", isPro: false },
    });
    expect(decision.action).toBe("block");
    expect(decision.blockers.map((blocker) => blocker.code)).toContain("paid_plan_required");
  });

  it("allows Docker frameworks with PRO", () => {
    const decision = decideDeployment({
      verdict: deployable({ framework: "streamlit", sdk: "docker", requiresPaidPlan: true }),
      identity: { name: "u", isPro: true },
    });
    expect(decision.action).toBe("deploy");
  });

  it("enforces the ZeroGPU budget for Gradio", () => {
    const decision = decideDeployment({
      verdict: deployable(),
      identity: { name: "u", isPro: false },
      zeroGpuUsed: 2,
      zeroGpuBudget: 2,
    });
    expect(decision.action).toBe("block");
    expect(decision.blockers.map((blocker) => blocker.code)).toContain("space_budget");
  });

  it("does not apply the ZeroGPU budget to Docker Spaces", () => {
    const decision = decideDeployment({
      verdict: deployable({ framework: "streamlit", sdk: "docker", requiresPaidPlan: true }),
      identity: { name: "u", isPro: true },
      zeroGpuUsed: 10,
      zeroGpuBudget: 10,
    });
    expect(decision.action).toBe("deploy");
  });

  it("reports analysis only without a token", () => {
    const decision = decideDeployment({ verdict: deployable(), identity: null });
    expect(decision.action).toBe("plan");
    expect(decision.blockers[0].code).toBe("plan_only");
  });
});
