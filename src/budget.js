/**
 * Wrap an agent so that it adds up what each call cost and refuses to start a call once the budget is
 * spent. A call's cost is only known afterwards, so spend can exceed the limit by at most that one call.
 * @param {Function} agent
 * @param {number} limitUsd
 * @returns {{agent: Function, spentUsd: () => number, exhausted: () => boolean}}
 */
export function createBudget(agent, limitUsd) {
  let spent = 0;
  const exhausted = () => spent >= limitUsd;
  return {
    async agent(args) {
      if (exhausted()) {
        throw Object.assign(new Error(`budget $${limitUsd} reached`), { code: 'BUDGET_EXHAUSTED' });
      }
      try {
        const res = await agent(args);
        spent += res.costUsd ?? 0;
        return res;
      } catch (err) {
        spent += err?.costUsd ?? 0;
        throw err;
      }
    },
    spentUsd: () => spent,
    exhausted,
  };
}
