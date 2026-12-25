# Gjendja e punës

Përditësohet pas çdo moduli, që puna të vazhdojë edhe në një bisedë tjetër.

## Ku jemi

Dega: `qa-automatik` · Etiketa e kthimit: `para-qa` → `315c7da`

| Niveli i provave | Mjeti | Sa | Gjendja |
|---|---|---|---|
| Bazë, migrime, RLS | 13 skedarë SQL | 55 migrime nga e para | ✅ |
| Logjika e moduleve | 5 skripte Node | 44 raste | ✅ |
| Pamjet | `pamjet.mjs` | 9 × 5 gjerësi × 2 tema = 90 | ✅ |
| Ekrani, me Supabase të rremë | `rrjedhat.mjs` | 2 × 3 motorrë = 6 | ✅ |
| **Me bazë të vërtetë prove** | `rrjedhat-baza.mjs` | 4 | ✅ |

## Niveli i bazës së vërtetë — si ngrihet

```
Postgres :5433 (baza "prova": 55 migrime, 2572 klientë, 57 plane)
   ↑ roli authenticator, auth.uid() si i Supabase-s
PostgREST :3011        ← RLS e vërtetë mbi JWT të vërtetë
   ↑
portali.mjs :3012      ← /rest/v1 → PostgREST, /auth/v1 → hyrje e thjeshtë
   ↑
aplikacioni :8746      ← supabase-js i vërtetë, kodi i paprekur
```

Nisja: `/opt/pgrst/postgrest /tmp/pgrst.conf &` pastaj `node scripts/rrjedhat-baza.mjs`.

## Çfarë mbetet pa provuar, dhe pse

- **GoTrue i vërtetë** (rivendosja e fjalëkalimit, skadimi i sesionit):
  portali nxjerr token, por nuk është GoTrue. Kërkon Docker — pra GitHub Actions.
- **Edge Functions** (`derguesi`, `llogarite`) dhe **Realtime**: njëlloj.
- Prodhimi nuk preket nga asnjë provë. Vercel Preview nuk përdoret.

## Radha e moduleve

1. ✅ hyrja — fjalëkalim i gabuar, ndërrim i detyruar, RLS e agjentit
2. ⏳ check-in / check-out
3. ⏳ porositë dhe komentet · 4. renditja · 5. shtimi i pikës · 6. offline
7. lokacioni · 8. menaxheri · 9. distributori · 10. admini · 11. raportet
12. dizajni në të gjitha madhësitë
