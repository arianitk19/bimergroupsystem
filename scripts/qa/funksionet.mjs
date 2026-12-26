/* ===================================================================
   funksionet.mjs — kush mund t'i thërrasë funksionet e fuqishme
   -------------------------------------------------------------------
   Nje funksion `security definer` ekzekutohet me te drejtat e pronarit: brenda
   tij RLS-ja nuk vlen. Prandaj pyetja nuk eshte "a ekziston nje politike", po
   "kush arrin ta thërrasë". Kjo i thërret si anonim dhe me rol te gabuar, dhe
   pret refuzim. Thirrjet behen permes HTTP-se, si nga nje perdorues i vertete.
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
    (e, out, err) => e ? rej(new Error(String(err || e.message).slice(0, 200))) : res(out.trim())));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (sub) => { const h = b64({ alg:'HS256', typ:'JWT' });
  const p = b64({ sub, role:'authenticated', exp: Math.floor(Date.now()/1000)+3600 });
  return `${h}.${p}.${createHmac('sha256', SEKRETI).update(`${h}.${p}`).digest('base64url')}`; };

let gabime = 0;
const prove = async (emri, f) => {
  try { await f(); console.log(`     ${emri} ok`); }
  catch (e) { gabime++; console.log(`     ✕ ${emri}`); console.log(`        ${String(e.message).slice(0, 170)}`); }
};
const thirr = async (emri, tok) => {
  const p = await fetch(`${PGRST}/rpc/${emri}`, { method: 'POST',
    headers: { 'content-type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: '{}' });
  return { status: p.status, trupi: (await p.text()).slice(0, 120) };
};

await prove('asnjë funksion security definer nuk i rri PUBLIC-ut', async () => {
  const n = Number(await sql(
    `select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace
      where s.nspname in ('public','app') and p.prosecdef
        and has_function_privilege('public', p.oid, 'execute')`));
  if (n > 0) throw new Error(`${n} funksione i rrinë ende PUBLIC-ut`);
});

await prove('anonimi nuk thërret asnjë funksion security definer', async () => {
  const lista = (await sql(
    `select string_agg(p.proname, ' ') from pg_proc p join pg_namespace s on s.oid=p.pronamespace
      where s.nspname='public' and p.prosecdef and pg_get_function_result(p.oid) <> 'trigger'`)).split(' ');
  if (lista.length < 5) throw new Error('lista doli e shkurtër — prova nuk provoi dot asgjë');
  const kaluan = [];
  for (const f of lista) {
    const { status } = await thirr(f, null);
    if (status >= 200 && status < 300) kaluan.push(f);
  }
  if (kaluan.length) throw new Error(`anonimi thirri: ${kaluan.join(', ')}`);
});

await prove('agjenti nuk merr asgjë nga funksionet e administratores', async () => {
  /* Pohimi i pare ishte "agjenti nuk arrin as ta therrasë". Ai ra, dhe hetimi
     tregoi se mbrojtja rri BRENDA funksionit: account_plan_status ka
     `where app.is_super_admin()`, pra kushdo mund ta therrasë dhe vetem
     administratorja merr rreshta. Me nje rol te vetem `authenticated` per te
     gjithe perdoruesit, filtrimi brenda funksionit eshte e vetmja rruge — pra
     prova ishte e gabuar, jo sistemi.
     Vetia e vertete qe duhet mbrojtur: agjenti merr ZERO, ndersa te dhenat
     ekzistojne. */
  const id = await sql(`select id from profiles where username='nerxhivanekasumi'`);
  const sa_ka = Number(await sql('select count(*) from app.account_plan'));
  if (sa_ka === 0) throw new Error('plani i llogarive është bosh — prova nuk provon dot asgjë');

  const p1 = await fetch(`${PGRST}/rpc/account_plan_status`, { method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token(id) }, body: '{}' });
  const d1 = await p1.json().catch(() => null);
  if (!Array.isArray(d1) || d1.length !== 0)
    throw new Error(`agjenti mori ${Array.isArray(d1) ? d1.length : '?'} rreshta nga ${sa_ka}`);

  /* admin_delete_user duhet te ndalojë me gabim, jo me heshtje. */
  const p2 = await thirr('admin_delete_user', token(id));
  if (p2.status >= 200 && p2.status < 300)
    throw new Error(`agjenti thirri admin_delete_user me sukses: ${p2.trupi}`);
});

await prove('administratorja i thërret ato që janë të sajat', async () => {
  /* Pa kete, prova e mesiperme do te kalonte edhe sikur funksioni te ishte
     prishur per te gjithe — dhe nje mbrojtje qe i ndalon te gjithe nuk eshte
     mbrojtje, eshte defekt. */
  const id = await sql(`select id from profiles where username='njomzajusaj'`);
  const p = await fetch(`${PGRST}/rpc/account_plan_status`, { method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token(id) }, body: '{}' });
  const d = await p.json().catch(() => null);
  const sa_ka = Number(await sql('select count(*) from app.account_plan'));
  if (!Array.isArray(d) || d.length !== sa_ka)
    throw new Error(`administratorja mori ${Array.isArray(d) ? d.length : '?'} nga ${sa_ka} rreshta`);
});

process.exit(gabime ? 1 : 0);
