export const AI_PRESETS = {
  AGGRESSIVE: {
    id: 'AGGRESSIVE',
    alignToleranceRad: (28 * Math.PI) / 180,
    minAttackRpmRatio: 0.45,
    retreatEnabled: false,
    preferredEngageDist: 4.5,
    hazardAvoidRadius: 2.3,
    pushToHazardBias: 0.15,
  },
  DEFENSIVE: {
    id: 'DEFENSIVE',
    alignToleranceRad: (16 * Math.PI) / 180,
    minAttackRpmRatio: 0.0,
    retreatEnabled: false,
    preferredEngageDist: 3.2,
    hazardAvoidRadius: 2.6,
    pushToHazardBias: 0.55,
  },
  COUNTER_SPINNER: {
    id: 'COUNTER_SPINNER',
    alignToleranceRad: (18 * Math.PI) / 180,
    minAttackRpmRatio: 0.82,
    retreatEnabled: true,
    preferredEngageDist: 5.8,
    hazardAvoidRadius: 2.7,
    pushToHazardBias: 0.25,
  },
};
