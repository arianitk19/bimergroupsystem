// ===================================================================
// llogarite — krijimi i llogarive dhe rivendosja e fjalekalimeve
// -------------------------------------------------------------------
// Vendosja e nje fjalekalimi kerkon celesin service_role. Ai celes nuk
// guxon te jete kurre ne shfletues, prandaj rri ketu: Supabase ia jep
// vete funksionit permes mjedisit dhe nuk e sheh askush.
//
// Fjalekalimi vjen nga shfletuesi i administratores drejt e ketu, dhe
// ruhet i koduar nga GoTrue. Nuk kalon kurre neper bazen e te dhenave
// si tekst dhe nuk shkruhet ne asnje log.
//
// Tri kontrolle para çdo veprimi:
//   1. kerkesa vjen nga nje super_admin aktiv
//   2. personi ndodhet ne planin e llogarive (app.account_plan)
//   3. askush nuk ia ndryshon fjalekalimin vetvetes nga ky ekran
//
// Vendosur permes editorit te Supabase me 13.12.2026. Kjo kopje rri ne
// repo qe kodi te mos jete vetem ne panel.
// ===================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_   = Deno.env.get("SUPABASE_URL")!;
const SERVIS = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON   = Deno.env.get("SUPABASE_ANON_KEY")!;
const DOMENI = Deno.env.get("AUTH_EMAIL_DOMAIN") ?? "bimergroup.local";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const pergjigje = (trup: unknown, status = 200) =>
  new Response(JSON.stringify(trup), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return pergjigje({ gabim: "Vetëm POST." }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return pergjigje({ gabim: "Pa autorizim." }, 401);

  const siPerdoruesi = createClient(URL_, ANON, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user }, error: eU } = await siPerdoruesi.auth.getUser();
  if (eU || !user) return pergjigje({ gabim: "Sesioni nuk vlen më." }, 401);

  const admin = createClient(URL_, SERVIS);

  const { data: prof } = await admin
    .from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (!prof || !prof.is_active || prof.role !== "super_admin")
    return pergjigje({ gabim: "Vetëm administratorja i menaxhon llogaritë." }, 403);

  let trup: any = {};
  try { trup = await req.json(); } catch { /* bosh */ }
  const veprimi    = String(trup.veprimi ?? "");
  const username   = String(trup.username ?? "").trim().toLowerCase();
  const fjalekalim = String(trup.fjalekalimi ?? "");

  if (!username) return pergjigje({ gabim: "Mungon përdoruesi." }, 400);
  if (fjalekalim.length < 6)
    return pergjigje({ gabim: "Fjalëkalimi duhet së paku 6 shenja." }, 400);

  // Skema `app` nuk ekspozohet nga PostgREST — me qellim. Prandaj plani
  // pyetet permes dritares `public.plani_ka_perdoruesin`, qe kthen vetem
  // po ose jo dhe thirret vetem nga roli i sherbimit.
  //
  // Gabimi NUK kapercehet: me pare `error` hidhej tej, keshtu qe nje
  // deshtim leximi shfaqej si "nuk eshte ne plan" per nje person qe ishte
  // fare mire ne plan, dhe e dergonte kerkimin ne drejtim te gabuar.
  const { data: nePlan, error: ePlan } = await admin
    .rpc("plani_ka_perdoruesin", { p_username: username });
  if (ePlan)
    return pergjigje({ gabim: "Plani i llogarive nuk u lexua dot: " + ePlan.message }, 500);
  if (!nePlan)
    return pergjigje({ gabim: "Ky përdorues nuk është në planin e llogarive." }, 400);

  const email = username + "@" + DOMENI;

  if (veprimi === "krijo") {
    const { data, error } = await admin.auth.admin.createUser({
      email, password: fjalekalim, email_confirm: true,
    });
    if (error) return pergjigje({ gabim: error.message }, 400);
    return pergjigje({ ok: true, mesazhi: "Llogaria u krijua.", id: data.user?.id });
  }

  if (veprimi === "rivendos") {
    const { data: p2 } = await admin
      .from("profiles").select("id").eq("username", username).maybeSingle();
    if (!p2) return pergjigje({ gabim: "Llogaria nuk ekziston ende." }, 404);
    if (p2.id === user.id)
      return pergjigje({ gabim: "Fjalëkalimin tënd ndryshoje nga ekrani yt." }, 400);

    const { error } = await admin.auth.admin.updateUserById(p2.id, { password: fjalekalim });
    if (error) return pergjigje({ gabim: error.message }, 400);

    await admin.from("profiles").update({ must_change_password: true }).eq("id", p2.id);

    return pergjigje({ ok: true, mesazhi: "Fjalëkalimi u rivendos." });
  }

  return pergjigje({ gabim: "Veprim i panjohur." }, 400);
});
