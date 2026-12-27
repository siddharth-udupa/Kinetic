import { LOOP_BUDGET_MS, MAX_VALHALLA_CALLS, MIN_ATTEMPT_TIMEOUT_MS } from "./config.js"
import type { Budget } from "./types.js"

export function createBudget(signal?: AbortSignal): Budget {
  return {
    signal,
    calls: 0,
    deadline: performance.now() + LOOP_BUDGET_MS,
  }
}

export function canCall(budget: Budget): boolean {
  return (
    !budget.signal?.aborted && budget.calls < MAX_VALHALLA_CALLS &&
    remainingBudgetMs(budget) >= MIN_ATTEMPT_TIMEOUT_MS
  )
}

export function remainingBudgetMs(budget: Budget): number {
  return budget.deadline - performance.now()
}

/** Stops any further attempts after a transport failure. */
export function stopBudget(budget: Budget): void {
  budget.deadline = 0
}
