-- =====================================================================
-- BIMER GROUP SYSTEM — 01: Skema ndihmese, extensions dhe tipet enum
-- =====================================================================
-- Te gjitha tipet jane ne shqip, njesoj si ne nderfaqe, qe kodi dhe
-- databaza te flasin te njejten gjuhe.

create extension if not exists "pgcrypto";
create extension if not exists "unaccent";

-- Skema `app` mban funksionet ndihmese. Nuk ekspozohet nga PostgREST,
-- prandaj klienti nuk i therret dot drejtperdrejt.
create schema if not exists app;

-- --------------------------------------------------------------- roles
create type public.user_role as enum (
  'super_admin',
  'menaxher',
  'agjent',
  'distributor'
);

-- Kolona "Bashkepunimi" e Excel-it: 1 / bosh / x
create type public.cooperation_status as enum (
  'bashkepunuese',   -- Excel: 1
  'jo',              -- Excel: bosh, i konfirmuar si jo-bashkepunues
  'nderprere',       -- Excel: x / X
  'paplotesuar'      -- Excel: bosh, ende i paverifikuar  (default i importit)
);

create type public.location_status as enum (
  'paverifikuar',    -- vetem adrese tekstuale, pa GPS
  'perafert',        -- GPS i kapur nje here, pa konfirmim
  'verifikuar'       -- GPS i konfirmuar ne terren
);

create type public.visit_status as enum (
  'ne_proces',       -- Check-in i bere, Check-out jo
  'perfunduar',
  'anuluar'
);

create type public.order_status as enum (
  'ne_pritje',
  'ne_distribuim',
  'e_dorezuar',
  'e_padergaur'
);

create type public.order_urgency as enum ('normale', 'urgjente');

create type public.import_row_status as enum (
  'importuar',
  'anashkaluar',     -- rresht bosh, numer pa emer
  'shenuar'          -- i importuar por me dyshim: dublikate, pa adrese, pa lloj
);

comment on schema app is 'Funksione ndihmese per RLS dhe logjike te brendshme. Nuk ekspozohet nga API.';
