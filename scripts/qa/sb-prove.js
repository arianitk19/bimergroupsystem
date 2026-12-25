/* ===================================================================
   sb-prove.js — dyshja e Supabase-s per provat ne shfletues
   -------------------------------------------------------------------
   Pse ekziston: provat e deritanishme matin pjese — nje funksion, nje
   ekran, nje politike. Asnje prej tyre nuk hyn si punetor dhe nuk e kalon
   diten nga fillimi ne fund. Kjo dyshe e lejon ate, pa prekur asnje baze.
   Zevendesohet me import map, pra kodi i aplikacionit nuk ndryshon fare
   per hir te provave — nje prove qe kerkon ndryshime ne prodhim provon
   diçka tjeter nga ajo qe niset.
   Te dhenat vijne nga window.__QA, qe e vendos secila prove: keshtu
   skedari nuk mban asnje supozim per permbajtjen.
   =================================================================== */
const Q = () => (window.__QA ||= { rpc: {}, tabelat: {}, thirrjet: [], sesioni: null });

const shkruaj = (lloji, emri, args) => { Q().thirrjet.push({ lloji, emri, args }); };
const pergjigje = (data, error = null) => Promise.resolve({ data, error });

/* Zinxhiri i from(): mban filtrat dhe i zbaton ne fund. Mbeshtet vetem ato
   qe perdor aplikacioni realisht — eq, is, in, contains, order, limit — dhe
   bie me nje gabim te qarte per çdo gje tjeter, ne vend qe te kthejë heshtje
   qe duket si rezultat bosh. */
function zinxhir(tabela) {
  const filtra = [];
  let kufi = null, rendit = null, veprimi = 'select', ngarkesa = null;

  const o = {
    select() { return o; },
    update(v) { veprimi = 'update'; ngarkesa = v; return o; },
    delete()  { veprimi = 'delete'; return o; },
    insert(v) { veprimi = 'insert'; ngarkesa = v; return o; },
    eq(k, v)  { filtra.push(r => r[k] === v); return o; },
    neq(k, v) { filtra.push(r => r[k] !== v); return o; },
    is(k, v)  { filtra.push(r => (v === null ? r[k] == null : r[k] === v)); return o; },
    in(k, v)  { filtra.push(r => v.includes(r[k])); return o; },
    contains(k, v) { filtra.push(r => Array.isArray(r[k]) && v.every(x => r[k].includes(x))); return o; },
    order(k, opt) { rendit = { k, zbrites: !!(opt && opt.ascending === false) }; return o; },
    limit(n) { kufi = n; return o; },
    single()      { return o.then(r => ({ data: (r.data || [])[0] ?? null, error: (r.data || []).length ? null : { message: 'asnje rresht' } })); },
    maybeSingle() { return o.then(r => ({ data: (r.data || [])[0] ?? null, error: null })); },
    then(res, rej) { return kryej().then(res, rej); }
  };

  function kryej() {
    const q = Q();
    const te_gjitha = q.tabelat[tabela] || [];
    let rr = te_gjitha.filter(r => filtra.every(f => f(r)));
    shkruaj(veprimi, tabela, { sa: rr.length, ngarkesa });

    if (veprimi === 'update') { rr.forEach(r => Object.assign(r, ngarkesa)); return pergjigje(rr); }
    if (veprimi === 'delete') { q.tabelat[tabela] = te_gjitha.filter(r => !rr.includes(r)); return pergjigje(rr); }
    if (veprimi === 'insert') {
      const shtuar = Array.isArray(ngarkesa) ? ngarkesa : [ngarkesa];
      q.tabelat[tabela] = [...te_gjitha, ...shtuar]; return pergjigje(shtuar);
    }
    if (rendit) rr = [...rr].sort((a, b) =>
      (a[rendit.k] > b[rendit.k] ? 1 : a[rendit.k] < b[rendit.k] ? -1 : 0) * (rendit.zbrites ? -1 : 1));
    if (kufi != null) rr = rr.slice(0, kufi);
    return pergjigje(rr);
  }
  return o;
}

export const sb = {
  from: (t) => zinxhir(t),
  rpc(emri, args) {
    shkruaj('rpc', emri, args);
    const q = Q();
    if (!(emri in q.rpc)) {
      /* Nje rpc i paparashikuar nuk kthehet si bosh: provat do te kalonin
         duke treguar ekrane te zbrazet dhe askush nuk do ta dinte. */
      return pergjigje(null, { message: `rpc i pa-pergatitur ne proven: ${emri}` });
    }
    const v = q.rpc[emri];
    return typeof v === 'function' ? pergjigje(v(args)) : pergjigje(v);
  },
  auth: {
    getSession: () => pergjigje({ session: Q().sesioni }),
    getUser:    () => pergjigje({ user: Q().sesioni ? Q().sesioni.user : null }),
    signInWithPassword(c) {
      shkruaj('auth', 'signInWithPassword', { email: c.email });
      const q = Q();
      if (q.hyrjaDeshton) return pergjigje(null, { message: q.hyrjaDeshton });
      q.sesioni = { user: { id: q.idIPerdoruesit || 'prove-id', email: c.email } };
      return pergjigje({ session: q.sesioni, user: q.sesioni.user });
    },
    signOut()    { shkruaj('auth', 'signOut', {}); Q().sesioni = null; return pergjigje(null); },
    updateUser(v) { shkruaj('auth', 'updateUser', { fushat: Object.keys(v) }); return pergjigje({ user: Q().sesioni?.user }); }
  },
  storage: { from: () => ({
    upload: (shteg) => { shkruaj('storage', 'upload', { shteg }); return pergjigje({ path: shteg }); },
    createSignedUrl: (shteg) => pergjigje({ signedUrl: '/prove/' + shteg })
  }) },
  channel: () => { const c = { on: () => c, subscribe: () => c, unsubscribe: () => {} }; return c; },
  removeChannel: () => {}
};

export function normalizeUsername(raw) { return String(raw || '').trim().toLowerCase(); }
export function usernameToEmail(u) { return normalizeUsername(u) + '@bimergroup.local'; }
export const PANEL = {
  agjent: '/app.html#/agjent', menaxher: '/app.html#/menaxher',
  distributor: '/app.html#/distributor', super_admin: '/app.html#/admin'
};
