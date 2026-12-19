import { start } from './start.jsx';
import { evidence } from './evidence.jsx';
import { reasoning } from './reasoning.jsx';
import { operations } from './operations.jsx';
import { api } from './api.jsx';
import { evaluation } from './evaluation.jsx';

export const collections = [
  ['Get started', start],
  ['Investigate', [...evidence, ...reasoning]],
  ['Verify and integrate', [...operations, api]],
  ['Research and evaluation', evaluation],
];
export const chapters = collections.flatMap(([, items]) => items);
