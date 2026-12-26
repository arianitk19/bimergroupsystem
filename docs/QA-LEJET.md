# Lejet, me numra

Nxjerrë nga `scripts/qa/tabela-lejeve.mjs`. Çdo numër matet përmes HTTP-së
si për një përdorues të vërtetë; numri i pritur nxirret nga vetë baza.

| rol | klientë | plane | vizita | porosi | auditim | shkrim jashtë lejes |
|---|---|---|---|---|---|---|
| anonim | refuzim | refuzim | refuzim | refuzim | refuzim | refuzim (401) |
| nerxhivanekasumi | 555 | 12 | 1 | 0 | 0 | bllokuar ✓ |
| lorentmjekiqi | 584 | 15 | 0 | 0 | 0 | bllokuar ✓ |
| prova.agjent3 | 711 | 15 | 0 | 0 | 0 | bllokuar ✓ |
| prova.agjent4 | 722 | 15 | 0 | 0 | 0 | bllokuar ✓ |
| lumnijepantina | 2572 | 57 | 1 | 0 | 0 | s'ka pikë jashtë lejes |
| ali | 0 | 57 | 0 | 0 | 0 | bllokuar ✓ |
| njomzajusaj | 2572 | 57 | 1 | 0 | 106 | s'ka pikë jashtë lejes |

**Ndarja e rajoneve:** 555 + 584 + 711 + 722 = **2572** — baras me 2572 klientët e Excel-it ✓

