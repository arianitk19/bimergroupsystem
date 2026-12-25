/* ===================================================================
   portali.mjs — ura mes aplikacionit te vertete dhe bazes se proves
   -------------------------------------------------------------------
   Dyshja e Supabase-s provon ekranin, por jo SQL-ne dhe jo RLS-ne: nje
   politike e gabuar do te kalonte e paverejtur. Ky portal e heq ate verber.
   Aplikacioni ngarkon supabase-js-in e vertete dhe flet HTTP; prapa rrijne
   PostgREST dhe Postgres-i me te 55 migrimet.
     /rest/v1/*  → PostgREST (RLS e vertete, JWT i vertete)
     /auth/v1/*  → hyrje e thjeshte qe nxjerr te njejtin token
   Auth-i nuk eshte GoTrue: ketu provohet qe emri dhe fjalekalimi i duhur
   japin nje sesion te vlefshem, dhe asgje me shume. Çdo gje qe varet nga
   GoTrue (rivendosja, skadimi i vertete) mbetet e shenuar si e pa provuar —
   me mire nje rresht i ndershem ne matrice se nje prove qe genjen.
   =================================================================== */
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';

export const SEKRETI = 'prove-sekret-vetem-per-prova-32-shkronja-gjate';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function token(sub, role = 'authenticated') {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ sub, role, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${h}.${p}.${createHmac('sha256', SEKRETI).update(`${h}.${p}`).digest('base64url')}`;
}

const lexoTrupin = (req) => new Promise((res) => {
  let t = ''; req.on('data', c => t += c); req.on('end', () => { try { res(JSON.parse(t || '{}')); } catch { res({}); } });
});

/* llogarite: { 'email': { id, password } } */
export function hapPortalin({ porta = 3012, pgrst = 3011, llogarite = {} }) {
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const dergo = (kodi, trup) => {
      res.writeHead(kodi, { 'content-type': 'application/json',
        'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS',
        'access-control-expose-headers': 'content-range' });
      res.end(trup === undefined ? '' : JSON.stringify(trup));
    };
    if (req.method === 'OPTIONS') return dergo(204);

    if (u.pathname.startsWith('/auth/v1/')) {
      const pjesa = u.pathname.slice('/auth/v1/'.length);
      if (pjesa === 'token') {
        const t = await lexoTrupin(req);
        const llog = llogarite[String(t.email || '').toLowerCase()];
        if (!llog || llog.password !== t.password)
          return dergo(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
        const user = { id: llog.id, email: t.email, aud: 'authenticated', role: 'authenticated' };
        return dergo(200, { access_token: token(llog.id), token_type: 'bearer',
          expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600,
          refresh_token: 'rifresko-' + llog.id, user });
      }
      if (pjesa === 'user') {
        const id = (Object.values(llogarite).find(l => (req.headers.authorization || '').includes(token(l.id))) || {}).id;
        if (req.method === 'PUT') { await lexoTrupin(req); return dergo(200, { id }); }
        return dergo(200, { id });
      }
      if (pjesa === 'logout') return dergo(204);
      return dergo(404, { error: 'i panjohur: ' + pjesa });
    }

    if (u.pathname.startsWith('/rest/v1/')) {
      const dest = `http://127.0.0.1:${pgrst}${u.pathname.slice('/rest/v1'.length)}${u.search}`;
      const kokat = { ...req.headers }; delete kokat.host; delete kokat.connection;
      const trup = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)
        ? await new Promise(r => { let t = ''; req.on('data', c => t += c); req.on('end', () => r(t)); }) : undefined;
      try {
        const p = await fetch(dest, { method: req.method, headers: kokat, body: trup || undefined });
        const teksti = await p.text();
        res.writeHead(p.status, { 'content-type': p.headers.get('content-type') || 'application/json',
          'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range',
          ...(p.headers.get('content-range') ? { 'content-range': p.headers.get('content-range') } : {}) });
        return res.end(teksti);
      } catch (e) { return dergo(502, { error: String(e.message) }); }
    }
    dergo(404, { error: 'jashte portalit' });
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r(server)));
}
