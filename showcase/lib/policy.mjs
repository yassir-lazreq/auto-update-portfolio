/**
 * Deployment policy.
 *
 * Pure decision function separating "can this repository be built" (detection)
 * from "is this account allowed to build it right now" (plan + budget). Keeping
 * it pure makes the guard that decides what gets published directly testable.
 */

/**
 * @param {object} input
 * @param {object} input.verdict      result of `analyzeRepo`
 * @param {{name: string, isPro: boolean}|null} input.identity
 * @param {number} [input.zeroGpuUsed]
 * @param {number} [input.zeroGpuBudget]
 * @returns {{action: "deploy"|"plan"|"block", blockers: Array<{code: string, message: string}>}}
 */
export function decideDeployment({ verdict, identity, zeroGpuUsed = 0, zeroGpuBudget = 2 }) {
  if (!verdict?.deployable) {
    return { action: "block", blockers: verdict?.blockers ?? [] };
  }

  if (!identity) {
    return {
      action: "plan",
      blockers: [{ code: "plan_only", message: "No Hugging Face token; analysis only." }],
    };
  }

  if (verdict.requiresPaidPlan && !identity.isPro) {
    return {
      action: "block",
      blockers: [
        ...(verdict.blockers ?? []),
        {
          code: "paid_plan_required",
          message: `${verdict.framework} needs a Docker Space, which Hugging Face requires a PRO plan for. Gradio apps deploy free.`,
        },
      ],
    };
  }

  if (verdict.sdk === "gradio" && zeroGpuUsed >= zeroGpuBudget) {
    return {
      action: "block",
      blockers: [
        ...(verdict.blockers ?? []),
        {
          code: "space_budget",
          message: `ZeroGPU allowance is full (${zeroGpuUsed}/${zeroGpuBudget}); free another Space or retry with PRO.`,
        },
      ],
    };
  }

  return { action: "deploy", blockers: [] };
}

/**
 * Blocker codes that depend on the Hugging Face account rather than on the
 * repository. A plan upgrade or a Space being deleted changes the answer with
 * no new commit, so a blocked entry carrying one of these codes is re-inspected
 * on the next run instead of being cached forever.
 */
export const ACCOUNT_DEPENDENT_BLOCKERS = ["paid_plan_required", "space_budget"];

/** @param {Array<{code: string}>} [blockers] */
export function isRetryableBlocked(blockers = []) {
  return blockers.some((blocker) => ACCOUNT_DEPENDENT_BLOCKERS.includes(blocker?.code));
}
