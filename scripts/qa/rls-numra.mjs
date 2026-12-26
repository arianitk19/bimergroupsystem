/* ===================================================================
   rls-numra.mjs — kufijte e qasjes, me numra, jo me pershtypje
   -------------------------------------------------------------------
   "Agjenti i sheh klientet" nuk provon asgje: edhe nje politike krejt e
   hapur do ta kalonte. Pyetja e vertete eshte sa sheh secili, dhe sa sheh
   nga te tjeret — qe duhet te jete zero.
   Çdo numer krahasohet me te verteten e nxjerre nga vete baza, jo me nje
   numer te shkruar ketu: nje prove qe mban numra te ngurte vjetrohet ne
   heshtje sapo ndryshojne te dhenat.
   Provohet lexim DHE shkrim. Nje politike qe fsheh nje rresht por e lejon
   ndryshimin e tij eshte me e rrezikshme se nje qe e tregon.
   =================================================================== */
import { execFile } from 'node:child_process';
import { createHmac } from 'node:crypto';

const BAZA = process.env.QA_BAZA || 'prova2';
const PGRST = 'http://127.0.0.1:3011';
const SEKRETI = 'prove-sekret-vetem-per-prova-32-shkronja-gjate';

const mjedisi = { ...process.env, PGHOST: '/tmp/pgsock', PGUSER: 'pgtest', PGPORT: '5433',
                  PATH: '/usr/lib/postgresql/16/bin:' + process.env.PATH };
const sql = (q) => new Promise((res, rej) =>
  execFile('psql', ['-d', BAZA, '-tAq', '-c', q], { env: mjedisi },
    (e, out, err) => e
      ? rej(new Error((String(err || e.message).match(/ERROR:[^\n]*(\n *DETAIL:[^\n]*)?/) || [String(e.message)])[0]))
      : res(out.trim())));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now()/1000) + 3600 });
  return `${h}.${p}.${createHmac('sha256', SEKRETI).update(`${h}.${p}`).digest('base64url')}`;
}
const merr = (rruga, tok) => fetch(PGRST + rruga, {
  headers: tok ? { Authorization: 'Bearer ' + tok, Prefer: 'count=exact' } : { Prefer: 'count=exact' } });

let gabime = 0;
const prove = async (emri, f) => {
  try { await f(); console.log(`     ${emri} ok`); }
  catch (e) { gabime++; console.log(`     ✕ ${emri}`); console.log(`        ${String(e.message).slice(0, 160)}`); }
};

/* ---- pergatitja: secili agjent merr nje territor te vetin -------- */
const ID = {};
for (const u of ['nerxhivanekasumi', 'lorentmjekiqi', 'lumnijepantina', 'ali', 'njomzajusaj'])
  ID[u] = await sql(`select id from profiles where username='${u}'`);

/* Territori i secilit merret BRENDA rajonit te tij. Pohimi i pare ra me 45
   pika te perbashketa dhe fajin e kishte pikerisht kjo rreshtjellje: i dhashe
   agjentes se Prishtines territorin Istogu, qe eshte i Dukagjinit, dhe agjenti
   i Dukagjinit e shihte ate permes rajonit te vet. 45 ishin saktesisht
   klientet e Istogut. Te dhenat ishin te paster — çdo klient eshte ne
   saktesisht nje plan, 2572 ne 2572 — gabimi ishte i proves. */
const territorNeRajonin = (u) => sql(
  `select t.id from territories t
     join route_plans rp on rp.territory_id = t.id
     join route_plan_clients rpc on rpc.route_plan_id = rp.id
    where t.region_id = (select region_id from profiles where username='${u}')
    group by t.id having count(rpc.client_id) > 20 order by t.id limit 1`);
const terr1 = await territorNeRajonin('nerxhivanekasumi');
const terr2 = await territorNeRajonin('lorentmjekiqi');
if (!terr1 || !terr2) { console.log('     ✕ pergatitja: nuk u gjet territor ne rajonin e agjentit'); process.exit(1); }

/* Pergatitja fshin gjithmone caktimet e meparshme para se te vendose te rejat.
   Pa kete rresht prova mat gjendjen e lene nga ekzekutimi i kaluar: me ndodhi
   pikerisht ashtu — rregullova caktimin, prova ra perseri me te njejtat 45
   pika, dhe shkaku ishte qe caktimi i vjeter rrinte ende ne baze. */
await sql(`delete from user_assignments where profile_id in ('${ID.nerxhivanekasumi}','${ID.lorentmjekiqi}')`);
await sql(`insert into user_assignments (profile_id, territory_id) values ('${ID.nerxhivanekasumi}', '${terr1}')`);
await sql(`insert into user_assignments (profile_id, territory_id) values ('${ID.lorentmjekiqi}', '${terr2}')`);

/* E verteta, e nxjerre nga vete baza me identitetin e secilit. */
const pritet = async (id) => Number(await sql(
  `select count(*) from (select set_config('request.jwt.claims', '{"sub":"${id}"}', true)) _,
          lateral app.accessible_client_ids() x`));

const nxirr = async (u) => {
  const p = await merr('/clients?select=id', token(ID[u]));
  const d = await p.json();
  return { status: p.status, set: new Set((Array.isArray(d) ? d : []).map(r => r.id)) };
};

await prove('agjenti sheh saktësisht pikat e territorit të vet', async () => {
  const a = await nxirr('nerxhivanekasumi');
  const pr = await pritet(ID.nerxhivanekasumi);
  if (pr === 0) throw new Error('përgatitja dështoi: pritej > 0 klientë');
  if (a.set.size !== pr) throw new Error(`sheh ${a.set.size}, baza thotë ${pr}`);
});

await prove('agjenti nuk sheh asnjë pikë jashtë rajonit të vet', async () => {
  /* Pohimi i pare ishte "dy agjentet nuk kane asnje pike te perbashket".
     Ai ra me 45 pika, dhe hetimi tregoi se nuk ishte rrjedhje: sipas
     kerkeses, agjenti sheh TERE rajonin e vet, jo vetem caktimin e tij, dhe
     45 kliente ndodhen ne plane te te dy rajoneve. Pra prova ishte e gabuar,
     jo sistemi.
     Pyetja e sakte eshte tjeter: a sheh agjenti ndonje pike qe NUK i takon
     rajonit te tij? Ajo matet duke marre pika qe dihet se jane jashte
     grupit te tij dhe duke i kerkuar nje per nje. */
  const a = await nxirr('nerxhivanekasumi');
  if (!a.set.size) throw new Error('grupi i agjentit është bosh — prova nuk provoi dot asgjë');
  const jashte = (await sql(
    `select string_agg(id::text, ' ') from (
       select c.id from clients c
        where c.id not in (
          select x from (select set_config('request.jwt.claims', '{"sub":"${ID.nerxhivanekasumi}"}', true)) _,
                 lateral app.accessible_client_ids() x)
        limit 5) y`)).split(' ').filter(Boolean);
  if (jashte.length < 5) throw new Error('nuk u gjetën pika jashtë grupit — prova pa kuptim');
  for (const id of jashte) {
    const p = await merr(`/clients?select=id&id=eq.${id}`, token(ID.nerxhivanekasumi));
    const d = await p.json().catch(() => []);
    if (Array.isArray(d) && d.length)
      throw new Error(`sheh pikën ${id.slice(0, 8)} që është jashtë rajonit të tij`);
  }
});

await prove('menaxherja i sheh të gjitha, agjenti jo — dallimi është real', async () => {
  const men = await nxirr('lumnijepantina'), agj = await nxirr('nerxhivanekasumi');
  if (men.set.size <= agj.set.size)
    throw new Error(`menaxherja sheh ${men.set.size}, agjenti ${agj.set.size}: pritej më shumë`);
  const te_gjitha = Number(await sql('select count(*) from clients'));
  if (men.set.size < te_gjitha * 0.5)
    throw new Error(`menaxherja sheh vetëm ${men.set.size} nga ${te_gjitha}`);
});

await prove('dy agjentë të rajoneve të ndryshme nuk kanë asnjë pikë të përbashkët', async () => {
  /* Tani ky pohim ka kuptim: secili agjent ka territor brenda rajonit te vet,
     dhe çdo klient ndodhet ne saktesisht nje plan (2572 ne 2572, e matur).
     Kur ra heren e pare, fajin e kishte caktimi i gabuar i proves, jo sistemi. */
  const a = await nxirr('nerxhivanekasumi'), b = await nxirr('lorentmjekiqi');
  if (!a.set.size || !b.set.size) throw new Error('njëri grup është bosh — prova nuk provoi dot asgjë');
  const perbashket = [...b.set].filter(x => a.set.has(x));
  if (perbashket.length) throw new Error(`${perbashket.length} pika të përbashkëta; pritej 0`);
});

await prove('agjenti nuk e ndryshon dot një pikë që nuk e sheh', async () => {
  const b = await nxirr('lorentmjekiqi');
  const huaj = [...b.set][0];
  const emriPara = await sql(`select name from clients where id='${huaj}'`);
  const p = await fetch(`${PGRST}/clients?id=eq.${huaj}`, { method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token(ID.nerxhivanekasumi),
      'content-type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ name: 'PROVË RLS' }) });
  const d = await p.json().catch(() => []);
  const emriPas = await sql(`select name from clients where id='${huaj}'`);
  if (emriPara !== emriPas) throw new Error(`emri ndryshoi: "${emriPara}" → "${emriPas}"`);
  if (Array.isArray(d) && d.length) throw new Error(`ndryshoi ${d.length} rreshta`);
});

await prove('administratorja e sheh auditimin, pra "bosh" s\'vjen nga tabelë e zbrazët', async () => {
  const sa = Number(await sql('select count(*) from audit_logs'));
  if (sa === 0) throw new Error('tabela e auditimit është bosh — prova nuk do të provonte asgjë');
  const p = await fetch(`${PGRST}/rpc/historiku`, { method: 'POST',
    headers: { Authorization: 'Bearer ' + token(ID.njomzajusaj), 'content-type': 'application/json' },
    body: JSON.stringify({ p_limit: 50 }) });
  const d = await p.json().catch(() => []);
  if (!Array.isArray(d) || d.length === 0) throw new Error(`administratorja sheh ${JSON.stringify(d).slice(0, 80)}`);
});

await prove('agjenti nuk e sheh auditimin, ndërsa ai ekziston', async () => {
  const p = await fetch(`${PGRST}/rpc/historiku`, { method: 'POST',
    headers: { Authorization: 'Bearer ' + token(ID.nerxhivanekasumi), 'content-type': 'application/json' },
    body: JSON.stringify({ p_limit: 50 }) });
  const d = await p.json().catch(() => []);
  if (Array.isArray(d) && d.length) throw new Error(`agjenti sheh ${d.length} rreshta`);
});

await prove('anonimi refuzohet, nuk merr listë bosh', async () => {
  const p = await merr('/clients?select=id&limit=1', null);
  if (p.status !== 401) throw new Error(`pritej 401, erdhi ${p.status} — baza e provës s'është besnike`);
});

process.exit(gabime ? 1 : 0);
