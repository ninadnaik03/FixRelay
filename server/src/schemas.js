import { z } from 'zod';

export const createInvestigation = z.object({
  title: z.string().trim().min(1).max(160),
  service: z.string().trim().min(1).max(100),
  environment: z.string().trim().min(1).max(100),
  status: z.enum(['open', 'monitoring', 'resolved']).default('open'),
  summary: z.string().max(5000).default(''),
  synthetic: z.boolean().default(false)
});

export const updateInvestigation = createInvestigation.partial();

export const evidenceInput = z.object({
  source: z.string().min(1), service: z.string().min(1), environment: z.string().min(1),
  observedAt: z.iso.datetime(), provenance: z.string().min(1),
  type: z.enum(['metric', 'log', 'trace', 'deploy', 'note']),
  payload: z.record(z.string(), z.unknown())
});

export const hypothesisInput = z.object({ text: z.string().min(1), rationale: z.string().default(''), category: z.string().optional(), service: z.string().optional(), environment: z.string().optional(), supportingEvidenceIds: z.array(z.string()).default([]), contradictingEvidenceIds: z.array(z.string()).default([]) });
export const deploymentInput = z.object({ owner: z.string().regex(/^[A-Za-z0-9_.-]+$/), repo: z.string().regex(/^[A-Za-z0-9_.-]+$/), sha: z.string().regex(/^[a-fA-F0-9]{40}$/) });
export const recoveryInput = z.object({ service: z.string().min(1), environment: z.string().min(1), metric: z.string().min(1), unit: z.string().min(1), before: z.number().finite(), after: z.number().finite().optional(), threshold: z.number().finite(), direction: z.enum(['below', 'above']), beforeWindow: z.string().min(1), afterWindow: z.string().optional(), evidenceIds: z.array(z.string()).default([]) });
