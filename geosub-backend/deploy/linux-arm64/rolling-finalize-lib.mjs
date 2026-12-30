import { validateSchedule, writeTimers } from './rolling-release-lib.mjs';

const confirmedDrain = receipt => Number.isSafeInteger(receipt?.probes) && receipt.probes >= 3;

function requirePostDeployFailure(prior) {
  // Older controllers overwrote step during reverse switching. Their only
  // timed bash invocation was the scheduled post-deploy gate.
  const timeout = prior.detail === 'spawnSync bash ETIMEDOUT; recovery=incomplete';
  const namedGate = /^(?:Command failed: (?:bash )?)?(?:\/[\w./-]+\/)?post-deploy-check\.sh; recovery=incomplete$/.test(prior.detail);
  if (prior.operation !== 'upgrade' || prior.status !== 'failed' || typeof prior.detail !== 'string' ||
      (!namedGate && !timeout) || (prior.failureStep !== undefined && prior.failureStep !== 'post_deploy') ||
      prior.recoveryPriceCheck !== undefined || prior.recoveryDrain !== undefined) {
    throw Error('Only an incompletely recovered post-deploy failure can be finalized');
  }
  const { migration, timers, schedule } = prior;
  if (migration?.required !== false || prior.backup !== undefined ||
      (migration.files !== undefined && (!Array.isArray(migration.files) || migration.files.length)) ||
      (migration.reason !== undefined && migration.reason !== 'database-inputs-unchanged')) {
    throw Error('Finalize forbids migrations');
  }
  if (timers !== undefined && (!timers || typeof timers !== 'object' || Array.isArray(timers))) {
    throw Error('Invalid timer evidence');
  }
  if (schedule === undefined) {
    // Legacy, unscheduled upgrades have no gate timeout or writer hold.
    if (timeout || prior.preparedAttempt !== undefined || Object.keys(timers ?? {}).length || prior.manualHold !== undefined ||
        prior.routeRecovery !== undefined || prior.recoveryFailure !== undefined ||
        (prior.step !== undefined && prior.step !== 'post_deploy')) throw Error('Unexpected recovery evidence');
    return;
  }
  // Without a preserved failure step, bind the anonymous bash timeout to
  // the original prepared build as well as the switch and recovery receipts.
  if (timeout && prior.failureStep === undefined &&
      (!/^\d{8}T\d{6}Z-\d{3}$/.test(prior.preparedAttempt) ||
       prior.target.id !== prior.target.commit.slice(0, 12) + '-' + prior.preparedAttempt)) {
    throw Error('Unproven post-deploy timeout');
  }
  // Only a stopped reverse switch before any recovery price receipt is
  // eligible. A historical writer snapshot is not proof of current state.
  if (prior.manualHold !== true || prior.routeRecovery !== 'incomplete' ||
      prior.step !== 'recovery_prices' || prior.recoveryFailure !== prior.step ||
      !Number.isSafeInteger(prior.priceCheck?.prices) || prior.priceCheck.prices <= 0 ||
      !confirmedDrain(prior.switchDrain) || !confirmedDrain(prior.beforeRecoveryStop) || prior.beforeCleanup !== undefined ||
      !Array.isArray(migration.files) || migration.reason !== 'database-inputs-unchanged') {
    throw Error('Incomplete post-deploy recovery evidence');
  }
  validateSchedule(schedule?.previous, schedule?.normal, false);
  if (!Array.isArray(schedule.drift) || schedule.drift.length ||
      Object.keys(timers ?? {}).length !== writeTimers.length || writeTimers.some(t =>
        timers[t]?.active !== true || timers[t].enabled !== 'enabled' || Object.keys(timers[t]).length !== 2)) {
    throw Error('Unexpected historical writer snapshot');
  }
}

// Finalize an already-serving, migration-free candidate after a transient
// post-deploy gate failure. Verification has no runtime mutation capability.
export async function finalizeExistingCandidate({ prior, state, expectedCommit, latestAttempt, liveDir, routeMatches, runtimeMatches }, { readSchedule, verify, record }) {
  requirePostDeployFailure(prior);
  if (!/^[a-f0-9]{40}$/.test(expectedCommit) || prior.target?.commit !== expectedCommit) throw Error('Exact candidate commit required');
  if (latestAttempt !== prior.id || JSON.stringify(state.active) !== JSON.stringify(prior.previous)) throw Error('Stale release attempt');
  if (liveDir !== prior.target.dir || !routeMatches || !runtimeMatches) throw Error('Candidate is not the already-serving runtime');
  if (prior.schedule) validateSchedule(prior.schedule.normal, readSchedule(), false);
  await verify(prior.target);
  if (prior.schedule) validateSchedule(prior.schedule.normal, readSchedule(), false);
  await record({ active: prior.target, previous: prior.previous });
}
