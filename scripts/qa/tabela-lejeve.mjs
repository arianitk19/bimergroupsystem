/* ===================================================================
   tabela-lejeve.mjs — kush sa sheh, dhe sa duhej te shihte
   -------------------------------------------------------------------
   Nje pohim si "agjenti i sheh klientet" nuk mat asgje. Kjo nxjerr nje
   tabele me numra per çdo rol: sa sheh, sa pritej, dhe a e ndryshon dot
   diçka qe nuk i takon. Numri i pritur nxirret nga vete baza me identitetin
   e secilit, kurse numri i pare vjen permes HTTP-se, si per nje perdorues
   te vertete — keshtu nje politike e gabuar nuk ka ku te fshihet.
   Te dhenat e proves krijohen vetem ne bazen e proves, kurre diku tjeter.
   =================================================================== */
import { execFile } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const BAZA = process.env.QA_BAZA || 'prova2';
const PGRST = 'http://127.0.0.1:3011';
const SEKRETI = 'prove-sekret-vetem-per-prova-32-shkronja-gjate';
const mjedisi = { ...process.env, PGHOST: '/tmp/pgsock', PGUSER: 'pgtest', PGPORT: '5433',
                  PATH: '/usr/lib/postgresql/16/bin:' + process.env.PATH };
const sql = (q) => new Promise((res, rej) =>
  execFile('psql', ['-d', BAZA, '-tAq', '-c', q], { env: mjedisi },
    /* Mesazhi i Postgres-it rri ne fund te daljes, pas komandes. Prerja e
       300 shenjave te para e fshihte pikerisht ate — diagnoza behej hamendje. */
    (e, out, err) => e
      ? rej(new Error((String(err || e.message).match(/ERROR:[^\n]*(\n *DETAIL:[^\n]*)?/) || [String(e.message)])[0]))
      : res(out.trim())));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (sub) => { const h = b64({ alg:'HS256', typ:'JWT' });
  const p = b64({ sub, role:'authenticated', exp: Math.floor(Date.now()/1000)+3600 });
  return `${h}.${p}.${createHmac('sha256', SEKRETI).update(`${h}.${p}`).digest('base64url')}`; };

const sheh = async (tabela, tok) => {
  const p = await fetch(`${PGRST}/${tabela}?select=id`, {
    headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
  if (p.status === 401) return 'refuzim';
  const d = await p.json().catch(() => null);
  return Array.isArray(d) ? d.length : `gabim ${p.status}`;
};

/* ---- 1. Dy agjente te tjere, qe te jene kater ------------------- */
const RAJONET = ['Prishtina', 'Dukagjini', 'Anamorava', 'Tereni New'];
const AGJENTET = ['nerxhivanekasumi', 'lorentmjekiqi', 'prova.agjent3', 'prova.agjent4'];
for (let i = 2; i < 4; i++) {
  const ka = await sql(`select count(*) from profiles where username='${AGJENTET[i]}'`);
  if (ka === '0') {
    const id = await sql(`select gen_random_uuid()`);
    await sql(`insert into auth.users (id, raw_user_meta_data) values ('${id}',
       jsonb_build_object('username','${AGJENTET[i]}','role','agjent'))`);
    await sql(`update profiles set role='agjent',
       region_id=(select id from regions where name='${RAJONET[i]}'), is_active=true,
       must_change_password=false where id='${id}'`);
  }
}
/* Secili agjent merr nje territor BRENDA rajonit te vet. */
for (let i = 0; i < 4; i++) {
  const pid = await sql(`select id from profiles where username='${AGJENTET[i]}'`);
  const terr = await sql(`select t.id from territories t
     join route_plans rp on rp.territory_id=t.id
     join route_plan_clients rpc on rpc.route_plan_id=rp.id
    where t.region_id=(select region_id from profiles where id='${pid}')
    group by t.id order by t.id limit 1`);
  await sql(`delete from user_assignments where profile_id='${pid}'`);
  if (terr) await sql(`insert into user_assignments (profile_id, territory_id) values ('${pid}','${terr}')`);
}

/* ---- 2. Te dhena prove: vizita, porosi, problem ----------------- */
if (await sql('select count(*) from visits') === '0') {
  for (const u of AGJENTET) {
    const pid = await sql(`select id from profiles where username='${u}'`);
    const rr = await sql(`select rpc.client_id||' '||rp.id||' '||rp.territory_id
       from route_plan_clients rpc join route_plans rp on rp.id=rpc.route_plan_id
       join territories t on t.id=rp.territory_id
      where t.region_id=(select region_id from profiles where id='${pid}') limit 1`);
    if (!rr) continue;
    const [kli, plan, terr] = rr.split(' ');
    /* Nje vizite e perfunduar kerkon dalje dhe kohezgjatje: kufizimi
       visits_finished_needs_checkout e ndalon gjysmen e nje vizite. */
    const vid = await sql(`insert into visits (client_id, route_plan_id, profile_id, actor_role,
        status, check_in_at, check_out_at, visit_date)
      values ('${kli}','${plan}','${pid}','agjent','perfunduar',
              now() - interval '10 minutes', now(), current_date) returning id`);
    await sql(`insert into orders (client_id, visit_id, route_plan_id, territory_id, created_by,
        status, note, order_date)
      values ('${kli}','${vid}','${plan}','${terr}','${pid}','ne_pritje','PROVË QA', current_date)`);
    await sql(`insert into problems (client_id, visit_id, profile_id, category, note)
      values ('${kli}','${vid}','${pid}','mbyllur','PROVË QA')`);
  }
}

/* ---- 3. Matja ---------------------------------------------------- */
const ROLET = [
  ['anonim', null], ...AGJENTET.map(u => [u, u]),
  ['lumnijepantina', 'lumnijepantina'], ['ali', 'ali'], ['njomzajusaj', 'njomzajusaj']
];
const TABELAT = ['clients', 'route_plans', 'visits', 'orders', 'audit_logs'];

/* ===================================================================
   PRITSHMERIA — nga kerkesa e biznesit dhe nga te dhenat, JO nga politikat.
   -------------------------------------------------------------------
   Versioni i meparshem e nxirrte numrin e pritur duke pyetur po RLS-ne, nga
   nje rruge tjeter. Ai krahason RLS-ne me vetveten: po te ishte politika e
   gabuar, te dy anet do te gabonin njesoj dhe prova do te kalonte. Tani
   numrat vijne nga struktura qe krijoi importi i Excel-it dhe nga rregullat
   qe ke vendosur ti:
     - agjenti  : klientet dhe planet e RAJONIT te vet
     - menaxherja, administratorja : gjithçka
     - distributori : klientet qe kane porosi; planet — shih PER-VENDIM.md
     - anonimi  : asgje
     - auditimi : vetem administratorja
   =================================================================== */
const TEGJITHA = {
  clients: await sql('select count(*) from clients'),
  route_plans: await sql('select count(*) from route_plans'),
  visits: await sql('select count(*) from visits'),
  orders: await sql('select count(*) from orders'),
  audit_logs: await sql('select count(*) from audit_logs')
};

const roli = (u) => sql(`select role::text from profiles where username='${u}'`);

const pritet = async (u, tabela) => {
  if (!u) return 'refuzim';
  const r = await roli(u);
  const id = await sql(`select id from profiles where username='${u}'`);

  if (r === 'super_admin') return TEGJITHA[tabela];
  if (r === 'menaxher')    return tabela === 'audit_logs' ? '0' : TEGJITHA[tabela];

  if (r === 'distributor') {
    if (tabela === 'clients')     return await sql('select count(distinct client_id) from orders');
    if (tabela === 'route_plans') return TEGJITHA.route_plans;   // për vendim — shih PER-VENDIM.md
    if (tabela === 'orders')      return TEGJITHA.orders;
    return '0';                                                   // vizitat, auditimi
  }

  /* Agjenti: rajoni i tij, i llogaritur nga lidhja plan→territor→rajon qe
     ndertoi importi. Asnje politike nuk hyn ne kete numer. */
  if (tabela === 'clients') return await sql(
    `select count(distinct rpc.client_id) from route_plan_clients rpc
       join route_plans rp on rp.id = rpc.route_plan_id
       join territories t on t.id = rp.territory_id
      where t.region_id = (select region_id from profiles where id='${id}')`);
  if (tabela === 'route_plans') return await sql(
    `select count(*) from route_plans rp join territories t on t.id = rp.territory_id
      where t.region_id = (select region_id from profiles where id='${id}')`);
  if (tabela === 'visits') return await sql(`select count(*) from visits where profile_id='${id}'`);
  if (tabela === 'orders') return await sql(`select count(*) from orders where created_by='${id}'`);
  return '0';                                                     // auditimi
};

const rreshta = [];
for (const [emri, u] of ROLET) {
  const tok = u ? token(await sql(`select id from profiles where username='${u}'`)) : null;
  const rr = { emri, pare: {}, pritur: {} };
  for (const t of TABELAT) { rr.pare[t] = await sheh(t, tok); rr.pritur[t] = await pritet(u, t); }

  /* Shkrim jashte lejes: nje klient qe ky perdorues nuk e sheh. */
  if (!u) rr.shkrim = 'refuzim (401)';
  else {
    const id = await sql(`select id from profiles where username='${u}'`);
    const huaj = await sql(
      `select c.id from clients c where c.id not in (
         select x from (select set_config('request.jwt.claims','{"sub":"${id}"}',true)) _,
                lateral app.accessible_client_ids() x) limit 1`);
    if (!huaj) rr.shkrim = 's\'ka pikë jashtë lejes';
    else {
      const para = await sql(`select name from clients where id='${huaj}'`);
      const p = await fetch(`${PGRST}/clients?id=eq.${huaj}`, { method: 'PATCH',
        headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json',
                   Prefer: 'return=representation' },
        body: JSON.stringify({ name: 'PROVË LEJE' }) });
      const d = await p.json().catch(() => []);
      const pas = await sql(`select name from clients where id='${huaj}'`);
      rr.shkrim = (para === pas && !(Array.isArray(d) && d.length))
        ? 'bllokuar ✓' : `NDRYSHOI ✗ (${p.status})`;
    }
  }
  rreshta.push(rr);
}

/* ---- 4. Tabela --------------------------------------------------- */
const qeliz = (p, pr) => (pr === '—' || p === pr || String(p) === String(pr)) ? `${p}` : `${p} (pritej ${pr})`;
let dal = '# Lejet, me numra\n\nNxjerrë nga `scripts/qa/tabela-lejeve.mjs`. Çdo numër matet përmes HTTP-së\nsi për një përdorues të vërtetë; numri i pritur nxirret nga vetë baza.\n\n';
dal += '| rol | klientë | plane | vizita | porosi | auditim | shkrim jashtë lejes |\n|---|---|---|---|---|---|---|\n';
let gabime = 0;
for (const r of rreshta) {
  const q = TABELAT.map(t => qeliz(r.pare[t], r.pritur[t]));
  if (q.some(x => x.includes('pritej')) || String(r.shkrim).includes('✗')) gabime++;
  dal += `| ${r.emri} | ${q.join(' | ')} | ${r.shkrim} |\n`;
}
/* Kontrolli qe nuk varet nga asnje politike: rajonet duhet ta ndajne bazen
   pa mbivendosje dhe pa mbetje. Ky numer vjen nga Excel-i, jo nga RLS-ja. */
const shuma = rreshta.filter(r => AGJENTET.includes(r.emri))
  .reduce((n, r) => n + (Number(r.pare.clients) || 0), 0);
const gjithsej = Number(TEGJITHA.clients);
dal += `\n**Ndarja e rajoneve:** ${rreshta.filter(r => AGJENTET.includes(r.emri))
  .map(r => r.pare.clients).join(' + ')} = **${shuma}**`;
if (shuma === gjithsej) dal += ` — baras me ${gjithsej} klientët e Excel-it ✓\n`;
else { dal += ` — pritej ${gjithsej} ✗\n`; gabime++; }

writeFileSync('docs/QA-LEJET.md', dal + '\n');
console.log(dal);
process.exit(gabime ? 1 : 0);
