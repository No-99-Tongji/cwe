import { PGlite } from '@electric-sql/pglite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const migration = new URL('../supabase/migrations/20261207100000_cwe_classroom_rooms.sql', import.meta.url);

export async function startClassroomDatabase() {
  const db = await PGlite.create();
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(await readFile(migration, 'utf8'));
  const table = 'public.classroom_rooms';
  const gateway = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const code = url.searchParams.get('code')?.slice(3);
    const revision = Number(url.searchParams.get('revision')?.slice(3));
    response.setHeader('Content-Type', 'application/json');
    try {
      if (url.pathname !== '/rest/v1/classroom_rooms') {
        response.writeHead(404).end('[]');
        return;
      }
      let result;
      if (request.method === 'GET') {
        result = await db.query(`select * from ${table} where code = $1`, [code]);
      } else if (request.method === 'DELETE') {
        await db.query(`delete from ${table} where expires_at < $1`, [url.searchParams.get('expires_at').slice(3)]);
        response.writeHead(204).end();
        return;
      } else if (request.method === 'PATCH' || request.method === 'POST') {
        let body = '';
        for await (const chunk of request) body += chunk;
        const state = JSON.parse(body);
        const values = [state.code, state.revision, state.expires_at, JSON.stringify(state.state)];
        if (request.method === 'PATCH') {
          result = await db.query(`update ${table} set revision = $2, expires_at = $3, state = $4 where code = $1 and revision = $5 returning *`, [...values, revision]);
        } else {
          result = await db.query(`insert into ${table} (code, revision, expires_at, state) values ($1, $2, $3, $4) on conflict do nothing returning *`, values);
          if (!result.rows.length) { response.writeHead(409).end('[]'); return; }
        }
      } else {
        response.writeHead(405).end('[]');
        return;
      }
      response.end(JSON.stringify(result.rows));
    } catch (error) {
      console.error('Local classroom database:', error.message);
      response.writeHead(500).end('[]');
    }
  });
  gateway.listen(0, '127.0.0.1');
  await once(gateway, 'listening');
  return {
    url: `http://127.0.0.1:${gateway.address().port}`,
    close: async () => {
      const stopped = once(gateway, 'close');
      gateway.close();
      gateway.closeAllConnections();
      await stopped;
      await db.close();
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const database = await startClassroomDatabase();
  const port = process.env.CLASSROOM_PREVIEW_PORT || '4179';
  const preview = spawn(process.execPath, ['node_modules/vinext/dist/cli.js', 'start', '--hostname', '127.0.0.1', '--port', port], {
    stdio: 'inherit',
    env: {
      ...process.env,
      LOCAL_PREVIEW: '1',
      CWE_CLASSROOM_LOCAL_DB_URL: database.url,
      WRANGLER_LOG_PATH: '.wrangler/wrangler.log',
    },
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => preview.kill(signal));
  }
  const [code] = await once(preview, 'exit');
  await database.close();
  process.exitCode = code ?? 0;
}
