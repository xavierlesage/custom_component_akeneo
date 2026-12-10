// Lancer avec : npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateJson} from '../src/jsonValidator.ts';

const valid = [
  '{}',
  '[]',
  '{"a": 1, "b": [true, false, null], "c": {"d": "é\\n\\u00e9"}}',
  '  [1, -2.5, 3e10, 0, -0.1E-2]  ',
  '"texte seul"',
  '42',
  '{\n  "nom": "Chaise",\n  "dimensions": {"h": 90, "l": 45}\n}',
];

for (const text of valid) {
  test(`valide : ${text.slice(0, 40)}`, () => {
    const result = validateJson(text);
    assert.equal(result.ok, true, JSON.stringify(result));
    if (result.ok) assert.deepEqual(result.value, JSON.parse(text));
  });
}

const invalid: Array<[string, string, RegExp, number?, number?]> = [
  // [texte, description, message attendu, ligne, colonne]
  ['', 'vide', /vide/],
  ['{"a": 1,}', 'virgule finale objet', /Virgule en trop avant « } »/, 1, 8],
  ['[1, 2,]', 'virgule finale tableau', /Virgule en trop avant « ] »/, 1, 6],
  ["{'a': 1}", 'guillemets simples clé', /guillemets simples/, 1, 2],
  ['{"a": \'b\'}', 'guillemets simples valeur', /Guillemet simple/],
  ['{a: 1}', 'clé non quotée', /Clé « a » sans guillemets/],
  ['{"a": 1 "b": 2}', 'virgule manquante', /Virgule manquante/, 1, 9],
  ['{"a": 1\n "b": 2}', 'virgule manquante multi-ligne', /Virgule manquante/, 2, 2],
  ['{"a": True}', 'True', /« True » inconnue/],
  ['{"a": None}', 'None', /« None » inconnue/],
  ['{"a" = 1}', 'égal au lieu de deux-points', /« : » attendu/],
  ['{"a": 1} // note', 'commentaire', /Commentaire/],
  ['{"a": "abc}', 'chaîne non terminée', /Chaîne non terminée/],
  ['{"a": "abc\n}', 'retour ligne dans chaîne', /Retour à la ligne/],
  ['{"a": [1, 2}', 'mauvais fermant', /« } » trouvé à la place de « ] »/],
  ['{"a": 1', 'objet non fermé', /Objet non fermé/],
  ['{"a": 1}}', 'accolade en trop', /Contenu inattendu/],
  ['{"a": 07}', 'zéro en tête', /Zéro non significatif/],
  ['{"a": 12,5}', 'virgule décimale', /Clé attendue|Nombre/],
  ['{"a": .5}', 'point en tête', /Nombre mal formé/],
  ['{"a": "c:\\dossier"}', 'antislash non échappé', /Séquence d’échappement invalide/],
  ['{“a”: 1}', 'guillemets typographiques', /typographique/],
  ['{"a": 1, "a": 2}', 'clé en double', /en double/],
  ['{"a":\u00a01}', 'espace insécable', /insécable/],
  ['{"a": 1};', 'point-virgule final', /Contenu inattendu/],
  ['{"a": 1; "b": 2}', 'point-virgule séparateur', /Virgule manquante/],
  ['{"a": undefined}', 'undefined', /« undefined » inconnue/],
  ['{"a": bonjour}', 'texte non quoté', /« bonjour » invalide/],
  ['\ufeff{}', 'BOM', /BOM/],
];

for (const [text, label, expected, line, column] of invalid) {
  test(`invalide (${label})`, () => {
    const result = validateJson(text);
    assert.equal(result.ok, false, `devrait être invalide : ${text}`);
    if (!result.ok) {
      assert.match(result.message, expected);
      if (line !== undefined) assert.equal(result.line, line, 'ligne');
      if (column !== undefined) assert.equal(result.column, column, 'colonne');
    }
    // Cohérence avec le moteur natif : ce que nous refusons, JSON.parse le refuse aussi
    // (sauf la clé en double, que JSON.parse accepte silencieusement).
    if (label !== 'clé en double') assert.throws(() => JSON.parse(text));
  });
}

test('extrait avec curseur sur la bonne colonne', () => {
  const result = validateJson('{"a": 1,}');
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.excerpt, '{"a": 1,}\n       ^');
});
