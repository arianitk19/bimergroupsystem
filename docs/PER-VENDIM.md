# Për vendim

Gjëra që i hasa duke provuar, që **nuk i ndryshova**, sepse vendimi është i
biznesit, jo i teknikës. Asgjë këtu nuk është prekur.

---

## 1. Distributori i sheh të gjitha planet

**Gjendja sot:** politika e `route_plans` thotë shprehimisht
`is_distributor() OR territory_id in (accessible_territory_ids())`. Pra një
distributor i sheh **të 57 planet**, edhe ato ku nuk ka asnjë porosi për të.

**E matur:** Ali sheh 57 plane, 4 klientë (ata me porosi) dhe 4 porosi.

**Pyetja:** a duhet kështu, apo vetëm planet që kanë porosi për të?

| Nëse mbetet si është | Nëse ngushtohet |
|---|---|
| Distributori e sheh tërë terrenin dhe e kupton ku bie çdo porosi | Sheh vetëm atje ku ka punë; më pak të dhëna të kompanisë në duart e tij |
| Një porosi e re në një plan të panjohur nuk e befason | Një plan pa porosi sot mund t'i duhet nesër |

**Shënim:** klientët tashmë janë të ngushtuar — sheh vetëm ata me porosi.
Pra pyetja është vetëm për listën e planeve.

**Mos e ndrysho pa përgjigjen tënde.** Kur të vendosësh, ndryshimi është një
migrim i vetëm mbi atë politikë, plus një rresht në tabelën e lejeve.

---

## 2. Adresa e prodhimit është e ngurtësuar në dy migrime

**Gjendja sot:** migrimet 49 dhe 51 e marrin adresën e dërguesit nga Vault-i,
me një rezervë të shkruar në kod:
`https://tszailnukiegljvefhzg.supabase.co/functions/v1/derguesi`.

**Pse ka rëndësi:** në çdo bazë ku Vault-i nuk e ka atë vlerë — një Supabase
lokale, CI-ja, një projekt i dytë prove — rezerva hyn në punë dhe puna cron
**i bie Edge Function-it të prodhimit**. Sot kjo nuk shkakton dëm, sepse
`derguesi_sekret` mungon lokalisht dhe thirrja refuzohet. Por mjafton që dikush
ta vendosë atë sekret në një bazë prove, dhe njoftimet e vërteta do t'u shkonin
punëtorëve nga një provë.

**Çfarë bëra:** asgjë në migrime. Në workflow-in e CI-së shuhen të gjitha punët
cron para se të ekzekutohen, dhe prova ndalet nëse mbetet qoftë edhe një që i
bie një adrese të jashtme.

**Pyetja:** a ta vendosim `derguesi_url` në Vault të prodhimit dhe ta heqim
rezervën nga kodi? Kjo kërkon që ti ta shtosh atë sekret **para** se të hiqet
rezerva — përndryshe dërguesi i prodhimit ndalet.

---

## 3. 86 grupe dublikatash

Të njohura nga më parë, të palëvizura. Ekrani i dublikatave i tregon, por
asgjë nuk bashkohet pa vendimin tënd.

---

## 4. 2572 pika pa koordinata

Lokacioni mbushet kur agjenti bën check-in për herë të parë. Deri atëherë
harta nuk ka ku të tregojë. Nuk është gabim — është punë që bëhet në terren.
