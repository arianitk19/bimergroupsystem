import { sb, usernameToEmail, PANEL } from './sb.js';

/* Mesazhet jane te qarta dhe nuk tregojne nese perdoruesi ekziston. */
export function authError(err) {
  const m = (err && err.message || '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid credentials'))
    return 'Përdoruesi ose fjalëkalimi nuk është i saktë.';
  if (m.includes('email not confirmed'))
    return 'Llogaria nuk është aktivizuar ende. Kontakto administratorin.';
  if (m.includes('rate') || m.includes('too many'))
    return 'Shumë tentativa njëra pas tjetrës. Prit një minutë dhe provo përsëri.';
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Nuk ka lidhje me serverin. Kontrollo internetin dhe provo përsëri.';
  return 'Kyçja nuk u krye. Provo përsëri.';
}

export async function signIn(username, password) {
  const { data, error } = await sb.auth.signInWithPassword({
    email: usernameToEmail(username),
    password
  });
  if (error) throw error;
  return data;
}

/* Profili vendos se ku shkon perdoruesi dhe nese lejohet te hyje fare. */
export async function loadProfile(userId) {
  let q = sb.from('profiles')
    .select('id, username, first_name, last_name, role, region_id, is_active, must_change_password, photo_url, location_consent_at');
  // Super admini i sheh te gjithe profilet, prandaj filtri sipas id-se eshte
  // i detyrueshem: pa te, .single() do te deshtonte pikerisht per te.
  if (!userId) {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('pa sesion');
    userId = user.id;
  }
  const { data, error } = await q.eq('id', userId).single();
  if (error) throw error;
  return data;
}

const PROFIL_KEY = 'bimer.profili';
export async function signOut() {
  try { localStorage.removeItem(PROFIL_KEY); } catch (_) {}
  try { await sb.auth.signOut(); } catch (_) {}
}

export function panelFor(role) {
  return PANEL[role] || '/app.html';
}

/* Perdoret nga çdo panel: kthen profilin ose e dergon ne login. */

function ruajProfilin(p) {
  try { localStorage.setItem(PROFIL_KEY, JSON.stringify(p)); } catch (_) {}
}

function profiliIRuajtur(userId) {
  try {
    const p = JSON.parse(localStorage.getItem(PROFIL_KEY) || 'null');
    return (p && p.id === userId) ? p : null;
  } catch (_) { return null; }
}

/** A ishte deshtimi per shkak te rrjetit, apo per shkak te te dhenave? */
function eshteRrjeti(e) {
  const m = ((e && e.message) || '').toLowerCase();
  return !navigator.onLine || m.includes('failed to fetch') || m.includes('network')
      || m.includes('load failed');
}

export async function requireProfile() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace('/'); throw new Error('pa sesion'); }

  let profile;

  // Kur shfletuesi e di qe nuk ka rrjet, nuk e provojme fare kerkesen:
  // Supabase riprovon me pauza dhe agjenti do te rrinte para nje ekrani
  // bosh rreth tete sekonda para se te dilte diçka.
  if (!navigator.onLine) {
    const ruajtur = profiliIRuajtur(session.user.id);
    if (ruajtur && ruajtur.is_active) { ruajtur.offline = true; return ruajtur; }
  }

  try {
    profile = await loadProfile(session.user.id);
    ruajProfilin(profile);
  } catch (e) {
    // Pa internet nuk e nxjerrim agjentin jashte: do t'i dukej sikur e
    // perzuri sistemi. Perdorim profilin e fundit te njohur dhe e themi
    // qarte se nuk ka lidhje. Roli vetem zgjedh panelin — te dhenat i
    // vendos RLS ne server, prandaj nje profil i ruajtur nuk hap asgje.
    const ruajtur = eshteRrjeti(e) ? profiliIRuajtur(session.user.id) : null;
    if (!ruajtur) { await signOut(); location.replace('/?e=pa-profil'); throw new Error('pa profil'); }
    ruajtur.offline = true;
    profile = ruajtur;
  }

  if (!profile.is_active) { await signOut(); location.replace('/?e=joaktiv'); throw new Error('joaktiv'); }

  // Nderrimin e fjalekalimit e detyron ruteri brenda app.html, jo ky funksion:
  // ndryshimi i hash-it nuk e ringarkon faqen, prandaj ketu do te mbetej bosh.
  return profile;
}
