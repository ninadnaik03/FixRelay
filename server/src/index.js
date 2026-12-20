import dotenv from 'dotenv';
import { app } from './app.js';
import { connectDatabase } from './db.js';

// The default is the repository root; an explicit file also supports isolated startup checks.
dotenv.config({ path: process.env.FIXRELAY_ENV_FILE || new URL('../../.env', import.meta.url) });
const port = Number(process.env.PORT || 3001);
await connectDatabase();
app.listen(port, () => console.log(`FixRelay API listening on ${port}`));
