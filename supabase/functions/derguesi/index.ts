// ===================================================================
// derguesi — nxjerr njoftimet nga radha dhe i çon ne telefona
// -------------------------------------------------------------------
// Thirret çdo pese minuta. Nuk vendos asgje vete: vendimi "a dergohet"
// rri ne baze, te njoftime_per_dergim(), pikerisht qe te provohet me
// teste pa pasur nevoje per rrjet — dhe ai eshte provuar (N1-N8).
// Ketu behet vetem puna qe baza nuk e ben dot: nenshkrimi VAPID,
// enkriptimi, dhe shkrimi i rezultatit mbrapsht.
//
// Çelesi privat VAPID rri si sekret ne Supabase. Nuk eshte kurre ne
// depo, ne shfletues, dhe nuk kalon ne asnje log.
//
// Pajisjet e vdekura: kur perdoruesi e çinstalon aplikacionin ose
// pastron te dhenat, sherbimi i push-it kthen 404 ose 410 pergjithmone.
// Numeruesi failed_count e nxjerr ate pajisje jashte radhes pas pese
// deshtimesh; pa te, i njejti telefon i vdekur do te provohej çdo pese
// minuta deri ne fund te botes.
//
// Vendosur permes editorit te Supabase. Kjo kopje rri ne repo qe kodi te
// mos jete vetem ne panel.
// ===================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const URL  = Deno.env.get("SUPABASE_URL")!;
const KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUB  = Deno.env.get("VAPID_PUBLIC_KEY")!;
const PRIV = Deno.env.get("VAPID_PRIVATE_KEY")!;
/* Kjo adrese shkon ne çdo kerkese push, ne krye te nenshkrimit. Sherbimet
   e push-it — Google, Apple, Mozilla — e perdorin per te lajmeruar nese
   diçka shkon keq nga ana jone: nje çeles i prishur, dergesa qe bllokohen,
   nje kufi i tejkaluar. Pra nuk eshte formalitet: nese eshte e sajuar, ai
   lajmerim nuk mberrin askund dhe problemi mesohet nga agjentet qe nuk po
   marrin njoftime. */
const KONTAKTI = Deno.env.get("VAPID_SUBJECT") ?? "mailto:info@bimergroup.com";
const SEKRETI  = Deno.env.get("DERGUESI_SEKRET") ?? "";

webpush.setVapidDetails(KONTAKTI, PUB, PRIV);
const sb = createClient(URL, KEY, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  // Vetem planifikuesi e therret. Pa kete, kushdo qe e di adresen do te
  // mund ta zbraste radhen e njoftimeve kur te donte.
  if (SEKRETI && req.headers.get("x-dergues-sekret") !== SEKRETI) {
    return new Response("jo", { status: 401 });
  }

  // 1. Te vonuarat shenohen nje here, qe te mos rishikohen pergjithmone.
  const { data: anashkaluar } = await sb.rpc("shenoji_te_vonuarat");

  // 2. Radha e dergimit.
  const { data: radha, error: gRadha } = await sb.rpc("njoftime_per_dergim", { p_sa: 200 });
  if (gRadha) return Response.json({ gabim: gRadha.message }, { status: 500 });
  if (!radha?.length) {
    return Response.json({ anashkaluar: anashkaluar ?? 0, derguar: 0, pajisje_te_vdekura: 0 });
  }

  // 3. Pajisjet e atyre personave, me nje kerkese te vetme.
  const persona = [...new Set(radha.map((n: any) => n.profile_id))];
  const { data: pajisjet } = await sb
    .from("push_subscriptions")
    .select("id, profile_id, endpoint, p256dh, auth")
    .in("profile_id", persona)
    .lt("failed_count", 5);

  const sipasPersonit = new Map<string, any[]>();
  for (const p of pajisjet ?? []) {
    if (!sipasPersonit.has(p.profile_id)) sipasPersonit.set(p.profile_id, []);
    sipasPersonit.get(p.profile_id)!.push(p);
  }

  let derguar = 0, tëVdekura = 0;
  const uDerguan: string[] = [];

  for (const n of radha as any[]) {
    const ptj = sipasPersonit.get(n.profile_id) ?? [];
    let njëraEci = false;

    for (const p of ptj) {
      const abonimi = { endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } };
      const trupi = JSON.stringify({
        title: n.title, body: n.body, kind: n.kind ?? "bimer", url: n.link ?? "/app.html",
      });
      try {
        // TTL 4 ore: me gjate nuk ka kuptim, sepse njoftimi i perket dites
        // se vet dhe sherbimi i push-it do ta mbante nje gje te kaluar.
        await webpush.sendNotification(abonimi, trupi, { TTL: 14400 });
        njëraEci = true; derguar++;
        await sb.from("push_subscriptions")
          .update({ last_ok_at: new Date().toISOString(), failed_count: 0 })
          .eq("id", p.id);
      } catch (e: any) {
        const kodi = e?.statusCode ?? 0;
        if (kodi === 404 || kodi === 410) {
          // Pajisja nuk ekziston me. Nxirret menjehere jashte radhes.
          await sb.from("push_subscriptions").update({ failed_count: 5 }).eq("id", p.id);
          tëVdekura++;
        } else {
          await sb.rpc("rrit_deshtimin", { p_id: p.id }).then(() => {}, () => {});
        }
      }
    }
    if (njëraEci) uDerguan.push(n.id);
  }

  // Nje njoftim quhet i derguar nese mberriti te paku ne nje pajisje: nje
  // person me telefonin dhe laptopin nuk duhet ta marre dy here ne radhe
  // vetem sepse njera prej tyre ishte offline.
  if (uDerguan.length) {
    await sb.from("notifications")
      .update({ sent_at: new Date().toISOString() })
      .in("id", uDerguan);
  }

  return Response.json({
    anashkaluar: anashkaluar ?? 0,
    derguar: uDerguan.length,
    dergime_ne_pajisje: derguar,
    pajisje_te_vdekura: tëVdekura,
  });
});
