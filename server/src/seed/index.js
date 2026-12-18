import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../db.js';
import { seedScenarios } from './scenarios.js';

await connectDatabase();
const count = await seedScenarios();
console.log(`Seeded ${count} synthetic scenarios`);
await disconnectDatabase();
