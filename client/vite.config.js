import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { researchSummary } from './research-data.js';
import { documentationExamples } from './docs-data.js';
import { demoFixtures } from './src/demo-fixtures.js';
import { diagnoseV4 } from '../server/src/domain/diagnosis-v4.js';
import policy from '../server/src/domain/intelligence-policy.json' with { type: 'json' };

const sources = {
  'virtual:fixrelay-docs': documentationExamples,
  'virtual:fixrelay-research': researchSummary,
  'virtual:fixrelay-demo-scores': () => demoFixtures.map(({ item }) => {
    const score = (evidence) => {
      const { status, reason, ranked } = diagnoseV4({ ...item, evidence }, { force: true, policy });
      return { status, reason, ranked: ranked.map(({ id, text, score, contributions }) => ({ id, text, score, contributions })) };
    };
    return [score(item.evidence.slice(0, 2)), score(item.evidence.slice(0, 3)), score(item.evidence.slice(0, 5))];
  }),
};
const productData = {
  name: 'fixrelay-product-data',
  resolveId(id) { if (Object.hasOwn(sources, id)) return '\0' + id; },
  load(id) {
    const key = id.slice(1);
    if (id.startsWith('\0') && Object.hasOwn(sources, key)) return 'export default ' + JSON.stringify(sources[key]());
  },
};

const base = process.env.FIXRELAY_BASE_PATH || '/';
if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) throw new Error('FIXRELAY_BASE_PATH must be an absolute directory path ending in /');

export default defineConfig({ base, plugins: [react(), productData], server: { proxy: { '/api': 'http://localhost:3001' } } });
