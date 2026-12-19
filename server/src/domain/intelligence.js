import selectedPolicy from './intelligence-policy.json' with { type: 'json' };
import { diagnoseV4 } from './diagnosis-v4.js';
import { planEvidence } from './acquisition-v4.js';

export function diagnose(item) {
  return diagnoseV4(item, { policy: selectedPolicy });
}

export function nextEvidence(item, diagnosis) {
  return diagnosis.abstain ? planEvidence(item, diagnosis).slice(0, 3) : [];
}
