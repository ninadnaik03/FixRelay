import dotenv from 'dotenv';
import { app } from './app.js';
import { connectDatabase } from './db.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });
const port = Number(process.env.PORT || 3001);
await connectDatabase();
app.listen(port, () => console.log(`FixRelay API listening on ${port}`));
