/**
 * Libellés des ingrédients (enregistrements de l'entité référentielle), pour
 * afficher « Sel et poivre » plutôt que le code « 138 ». Seuls les ingrédients
 * en écart sont chargés : quelques appels au plus.
 */
export const loadIngredientLabels = async (
  referenceEntityCode: string,
  codes: string[],
  locale: string,
): Promise<Map<string, string>> => {
  const labels = new Map<string, string>();
  await Promise.all(
    [...new Set(codes)].map(async recordCode => {
      try {
        const record = (await globalThis.PIM.api.reference_entity_record_v1.get({referenceEntityCode, recordCode})) as unknown as {
          values?: Record<string, Array<{locale?: string | null; data?: unknown}>>;
        };
        const candidates = record.values?.label ?? [];
        const value = candidates.find(candidate => candidate.locale === locale) ?? candidates.find(candidate => typeof candidate.data === 'string');
        if (typeof value?.data === 'string' && value.data.trim() !== '') labels.set(recordCode, value.data.trim());
      } catch {
        // Enregistrement introuvable : on affichera son code.
      }
    }),
  );
  return labels;
};
