# Lejet, me numra

Nxjerrë nga `scripts/qa/tabela-lejeve.mjs`. Çdo numër matet përmes HTTP-së
si për një përdorues të vërtetë; numri i pritur nxirret nga vetë baza.

| rol | klientë | plane | vizita | porosi | auditim | shkrim jashtë lejes |
|---|---|---|---|---|---|---|
| anonim | refuzim | refuzim | refuzim | refuzim | refuzim | refuzim (401) |
| nerxhivanekasumi | 555 | 12 | 1 | 1 | 0 | bllokuar ✓ |
| lorentmjekiqi | 584 | 15 | 1 | 1 | 0 | bllokuar ✓ |
| prova.agjent3 | 711 | 15 | 1 | 1 | 0 | bllokuar ✓ |
| prova.agjent4 | 722 | 15 | 1 | 1 | 0 | bllokuar ✓ |
| lumnijepantina | 2572 | 57 | 4 | 4 | 0 | s'ka pikë jashtë lejes |
| ali | 4 | 57 | 0 | 4 | 0 | bllokuar ✓ |
| njomzajusaj | 2572 | 57 | 4 | 4 | 166 | s'ka pikë jashtë lejes |

