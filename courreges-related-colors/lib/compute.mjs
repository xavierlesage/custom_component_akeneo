/**
 * Logique pure (sans appel API) du calcul de « related_colors ».
 *
 * Vocabulaire :
 * - modèle racine : product model sans parent (niveau « modèle matière ») ;
 * - sous-modèle   : product model dont le parent est un modèle racine (axe couleur) ;
 * - groupe        : ensemble des sous-modèles qui partagent le même code modèle matière.
 */

/**
 * Valeur d'un attribut dans un objet `values` Akeneo, pour une locale et un scope donnés.
 * Une valeur non localisable (locale null) ou non scopable (scope null) convient toujours.
 */
export function valueFor(values, attributeCode, { locale = null, scope = null } = {}) {
  const entries = values?.[attributeCode];
  if (!Array.isArray(entries)) return null;
  const match = entries.find(
    (v) => (v.locale === null || v.locale === locale) && (v.scope === null || v.scope === scope),
  );
  if (!match || match.data === null || match.data === undefined) return null;
  return typeof match.data === 'string' ? match.data.trim() || null : match.data;
}

/**
 * Niveau de la variante de famille où se trouve un attribut :
 * 0 = modèle racine (attributs communs), 1 = premier niveau de variation, 2 = second niveau.
 * Renvoie aussi les axes du niveau 1 et le nombre de niveaux.
 */
export function attributeLevel(familyVariant, attributeCode) {
  const sets = familyVariant.variant_attribute_sets ?? [];
  const found = sets.find((s) => (s.attributes ?? []).includes(attributeCode));
  const level1 = sets.find((s) => s.level === 1);
  return {
    level: found ? found.level : 0,
    levels: sets.length,
    level1Axes: level1?.axes ?? [],
  };
}

/**
 * Construit le plan de mise à jour.
 *
 * @param {Array} subModels  [{code, family, familyVariant, parent, articleCode, groupKey, currentValue}]
 * @param {Object} options   {separator, includeSelf, maxLength}
 * @returns {Array} une ligne par sous-modèle, avec la valeur calculée et un statut
 */
export function buildPlan(subModels, { separator = ';', includeSelf = false, maxLength = null } = {}) {
  const groups = new Map();
  for (const sm of subModels) {
    if (!sm.groupKey) continue;
    if (!groups.has(sm.groupKey)) groups.set(sm.groupKey, []);
    groups.get(sm.groupKey).push(sm);
  }

  return subModels.map((sm) => {
    const base = {
      code: sm.code,
      family: sm.family,
      familyVariant: sm.familyVariant,
      parent: sm.parent,
      groupKey: sm.groupKey,
      articleCode: sm.articleCode,
      currentValue: sm.currentValue ?? null,
    };

    if (!sm.groupKey) {
      return { ...base, newValue: null, groupSize: 0, status: 'ignoré', note: 'code modèle matière introuvable' };
    }

    const group = groups.get(sm.groupKey);
    const codes = [
      ...new Set(
        group
          .filter((other) => includeSelf || other.code !== sm.code)
          .map((other) => other.articleCode)
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));

    const missing = group.filter((other) => !other.articleCode).map((other) => other.code);
    const notes = [];
    if (!sm.articleCode) notes.push('code article absent sur ce sous-modèle');
    const othersMissing = missing.filter((c) => c !== sm.code);
    if (othersMissing.length) notes.push(`code article absent sur : ${othersMissing.join(', ')}`);

    const newValue = codes.length ? codes.join(separator) : null;
    if (newValue && maxLength && newValue.length > maxLength) {
      notes.push(`valeur trop longue (${newValue.length} > ${maxLength} caractères)`);
      return { ...base, newValue, groupSize: group.length, status: 'erreur', note: notes.join(' ; ') };
    }

    // Même liste dans un autre ordre (saisie manuelle) : rien à réécrire.
    const sameSet = (a, b) => {
      if (!a || !b) return a === b;
      const norm = (s) => s.split(separator).map((x) => x.trim()).filter(Boolean).sort().join('\n');
      return norm(a) === norm(b);
    };

    let status;
    if (sameSet(sm.currentValue ?? null, newValue)) status = 'inchangé';
    else if (newValue === null) status = 'à vider';
    else if (!sm.currentValue) status = 'à créer';
    else status = 'à modifier';

    return { ...base, newValue, groupSize: group.length, status, note: notes.join(' ; ') };
  });
}

/** Petit export CSV (séparateur « ; », guillemets systématiques, BOM pour Excel). */
export function toCsv(rows, columns) {
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const lines = [columns.map((c) => esc(c.label)).join(';')];
  for (const row of rows) lines.push(columns.map((c) => esc(row[c.key])).join(';'));
  return '﻿' + lines.join('\r\n') + '\r\n';
}
