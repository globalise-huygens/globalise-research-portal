import { readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const [sqlPath, dbPath] = process.argv.slice(2);
if (!sqlPath || !dbPath) {
  throw new Error('Usage: node createGlobaliseDb.ts <fixture .sql> <output .db>');
}

rmSync(dbPath, { force: true });
const database = new DatabaseSync(dbPath);
database.exec(`BEGIN;\n${readFileSync(sqlPath, 'utf8')}\nCOMMIT;`);
database.close();
console.log(`Created ${dbPath} from ${sqlPath}`);
