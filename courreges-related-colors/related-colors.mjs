#!/usr/bin/env node
/**
 * Calcule l'attribut « related_colors » des sous-modèles couleur :
 * pour chaque sous-modèle, la liste des codes articles des AUTRES sous-modèles
 * qui partagent le même code modèle matière, séparés par « ; ».
 *
 *   node related-colors.mjs            → simulation (aucune écriture dans le PIM)
 *   node related-colors.mjs --apply    → écrit les valeurs qui changent
 *
 * Configuration : fichier .env (voir .env.example).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AkeneoClient } from './lib/akeneo.mjs';
import { attributeLevel, buildPlan, toCsv, valueFor } from './lib/compute.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const APPLY = process.argv.includes('--apply');

// ---------------------------------------------------------------- configuration
function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
loadEnv(join(here, '.env'));

const env = (k, d = '') => (process.env[k] ?? d).trim();
const cfg = {
  host: env('PIM_HOST'),
  clientId: env('CLIENT_ID'),
  clientSecret: env('CLIENT_SECRET'),
  username: env('PIM_USERNAME'),
  password: env('PASSWORD'),
  target: env('TARGET_ATTRIBUTE', 'related_colors'),
  articleAttr: env('ARTICLE_CODE_ATTRIBUTE'),
  matiereAttr: env('MODELE_MATIERE_ATTRIBUTE'),
  locale: env('LOCALE') || null,
  scope: env('SCOPE') || null,
  separator: env('SEPARATOR', ';') || ';',
  includeSelf: env('INCLUDE_SELF', 'false') === 'true',
  onlyFamilies: env('FAMILIES').split(',').map((s) => s.trim()).filter(Boolean),
};

const missing = ['host', 'clientId', 'clientSecret', 'username', 'password'].filter((k) => !cfg[k]);
if (missing.length) {
  console.error(`Configuration incomplète dans .env : ${missing.join(', ')} (voir .env.example).`);
  process.exit(1);
}

const asText = (v) => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v));

// ---------------------------------------------------------------- exécution
const api = new AkeneoClient(cfg.host);
await api.authenticate(cfg);
const started = Date.now();
console.log(`Mode : ${APPLY ? 'ÉCRITURE (--apply)' : 'SIMULATION (aucune écriture)'}`);

// 1. Attribut cible
const attr = await api.get(`/api/rest/v1/attributes/${encodeURIComponent(cfg.target)}`);
if (attr.localizable && !cfg.locale) throw new Error(`« ${cfg.target} » est localisable : renseigner LOCALE dans .env.`);
if (attr.scopable && !cfg.scope) throw new Error(`« ${cfg.target} » est scopable : renseigner SCOPE dans .env.`);
const maxLength =
  attr.type === 'pim_catalog_text' ? attr.max_characters ?? 255 : attr.max_characters ?? null;
console.log(
  `Attribut cible : ${cfg.target} (${attr.type}${attr.localizable ? ', localisable' : ''}${attr.scopable ? ', scopable' : ''}` +
    `${maxLength ? `, ${maxLength} caractères max` : ''})`,
);
const ctx = { locale: cfg.locale, scope: cfg.scope };

// 2. Familles qui portent l'attribut
let families = (await api.all('/api/rest/v1/families?limit=100')).filter((f) => f.attributes.includes(cfg.target));
if (cfg.onlyFamilies.length) families = families.filter((f) => cfg.onlyFamilies.includes(f.code));
console.log(`Familles avec « ${cfg.target} » : ${families.length}`);

// 3. Variantes de famille : l'attribut doit être au niveau 1 (sous-modèle couleur) d'une variante à 2 niveaux
const eligibleVariants = new Set();
const anomalies = [];
for (const family of families) {
  const variants = await api.all(`/api/rest/v1/families/${encodeURIComponent(family.code)}/variants?limit=100`);
  if (!variants.length) anomalies.push(`${family.code} : aucune variante de famille (pas de modèles produits)`);
  for (const v of variants) {
    const { level, levels, level1Axes } = attributeLevel(v, cfg.target);
    const label = `${family.code} / ${v.code} (axes niveau 1 : ${level1Axes.join(', ') || '—'})`;
    if (level === 1 && levels === 2) eligibleVariants.add(v.code);
    else if (level === 0) anomalies.push(`${label} : attribut au niveau du modèle racine, valeur commune à toutes les couleurs → ignorée`);
    else if (level === 1 && levels === 1) anomalies.push(`${label} : attribut au niveau des produits variants (variante à 1 niveau) → non géré`);
    else anomalies.push(`${label} : attribut au niveau ${level} (produits variants) → ignorée`);
  }
}
console.log(`Variantes de famille éligibles : ${eligibleVariants.size}`);

// 4. Modèles produits de ces familles
const familyCodes = families.map((f) => f.code);
let models;
try {
  const search = encodeURIComponent(JSON.stringify({ family: [{ operator: 'IN', value: familyCodes }] }));
  models = await api.all(`/api/rest/v1/product-models?limit=100&pagination_type=search_after&search=${search}`);
} catch (e) {
  if (e.status !== 422 && e.status !== 400) throw e;
  console.log('Filtre « family » refusé sur les modèles produits : lecture de tous les modèles puis filtrage local.');
  models = (await api.all('/api/rest/v1/product-models?limit=100&pagination_type=search_after')).filter((m) =>
    familyCodes.includes(m.family),
  );
}
const roots = new Map(models.filter((m) => !m.parent).map((m) => [m.code, m]));
const subModels = models
  .filter((m) => m.parent && eligibleVariants.has(m.family_variant))
  .map((m) => {
    const root = roots.get(m.parent);
    const groupKey = cfg.matiereAttr
      ? asText(valueFor(m.values, cfg.matiereAttr, ctx) ?? valueFor(root?.values, cfg.matiereAttr, ctx))
      : m.parent;
    return {
      code: m.code,
      family: m.family,
      familyVariant: m.family_variant,
      parent: m.parent,
      articleCode: cfg.articleAttr ? asText(valueFor(m.values, cfg.articleAttr, ctx)) : m.code,
      groupKey,
      currentValue: asText(valueFor(m.values, cfg.target, ctx)),
    };
  });
console.log(`Modèles produits lus : ${models.length} (dont ${subModels.length} sous-modèles couleur éligibles)`);

// 5. Plan
const plan = buildPlan(subModels, { separator: cfg.separator, includeSelf: cfg.includeSelf, maxLength });
const byStatus = Object.groupBy(plan, (r) => r.status);
const groupCount = new Set(plan.map((r) => r.groupKey).filter(Boolean)).size;

console.log(`\nGroupes « modèle matière » : ${groupCount}`);
for (const status of ['à créer', 'à modifier', 'à vider', 'inchangé', 'ignoré', 'erreur']) {
  if (byStatus[status]) console.log(`  ${status.padEnd(11)} ${byStatus[status].length}`);
}

const toWrite = plan.filter((r) => ['à créer', 'à modifier', 'à vider'].includes(r.status));
if (toWrite.length) {
  console.log('\nExemples :');
  for (const r of toWrite.slice(0, 15)) {
    console.log(`  ${r.code} [${r.groupKey}] : « ${r.currentValue ?? ''} » → « ${r.newValue ?? ''} »`);
  }
  if (toWrite.length > 15) console.log(`  … et ${toWrite.length - 15} autres (voir le CSV)`);
}
const withNotes = plan.filter((r) => r.note);
if (withNotes.length) console.log(`\nLignes avec remarque (codes articles absents, valeur trop longue…) : ${withNotes.length}`);
if (anomalies.length) {
  console.log('\nVariantes de famille non traitées :');
  for (const a of anomalies) console.log(`  - ${a}`);
}

// 6. Rapport CSV
mkdirSync(join(here, 'out'), { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const csvPath = join(here, 'out', `related-colors-${APPLY ? 'apply' : 'simulation'}-${stamp}.csv`);
writeFileSync(
  csvPath,
  toCsv(plan, [
    { key: 'status', label: 'Statut' },
    { key: 'family', label: 'Famille' },
    { key: 'familyVariant', label: 'Variante de famille' },
    { key: 'groupKey', label: 'Modèle matière' },
    { key: 'parent', label: 'Modèle racine' },
    { key: 'code', label: 'Sous-modèle' },
    { key: 'articleCode', label: 'Code article' },
    { key: 'groupSize', label: 'Couleurs dans le groupe' },
    { key: 'currentValue', label: `${cfg.target} actuel` },
    { key: 'newValue', label: `${cfg.target} calculé` },
    { key: 'note', label: 'Remarque' },
  ]),
);
console.log(`\nRapport : ${csvPath}`);

// 7. Écriture (uniquement avec --apply)
if (APPLY && toWrite.length) {
  let ok = 0;
  const failures = [];
  for (let i = 0; i < toWrite.length; i += 100) {
    const batch = toWrite.slice(i, i + 100).map((r) => ({
      code: r.code,
      values: {
        [cfg.target]: [
          { locale: attr.localizable ? cfg.locale : null, scope: attr.scopable ? cfg.scope : null, data: r.newValue },
        ],
      },
    }));
    for (const line of await api.patchProductModels(batch)) {
      if (line.status_code === 204 || line.status_code === 201) ok++;
      else failures.push(`${line.code} : ${line.status_code} ${line.message ?? ''} ${JSON.stringify(line.errors ?? '')}`);
    }
  }
  console.log(`\nÉcriture : ${ok} sous-modèle(s) mis à jour, ${failures.length} échec(s).`);
  for (const f of failures) console.log(`  - ${f}`);
  if (failures.length) process.exitCode = 2;
} else if (!APPLY) {
  console.log('Simulation terminée : rien n’a été écrit dans le PIM.');
}
console.log(`${api.calls} appel(s) API, ${((Date.now() - started) / 1000).toFixed(1)} s.`);
