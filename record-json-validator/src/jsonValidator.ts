/**
 * Validateur JSON strict (RFC 8259) avec messages d'erreur en français.
 *
 * Pourquoi ne pas se contenter de JSON.parse ? Ses messages varient selon le
 * navigateur et ne donnent pas toujours la ligne / colonne. Ce parseur
 * indique précisément où se trouve l'erreur et propose une piste de
 * correction pour les fautes de frappe les plus courantes (virgule en trop,
 * guillemets simples, clé non quotée, commentaire, True/None, etc.).
 */

export type JsonValidationResult =
  | {ok: true; value: unknown}
  | {
      ok: false;
      message: string;
      hint?: string;
      offset: number;
      line: number;
      column: number;
      excerpt: string;
    };

class JsonSyntaxError extends Error {
  readonly offset: number;
  readonly hint?: string;

  constructor(message: string, offset: number, hint?: string) {
    super(message);
    this.offset = offset;
    this.hint = hint;
  }
}

const WHITESPACE = new Set([' ', '\t', '\n', '\r']);
const TYPOGRAPHIC_QUOTES = new Set(['“', '”', '„', '«', '»', '‘', '’']);
const NON_JSON_LITERALS: Record<string, string> = {
  True: 'true',
  TRUE: 'true',
  False: 'false',
  FALSE: 'false',
  None: 'null',
  NULL: 'null',
  Null: 'null',
  nil: 'null',
  undefined: 'null',
  NaN: 'un nombre ou null',
  Infinity: 'un nombre ou null',
};

const describe = (char: string | undefined): string => {
  if (char === undefined) return 'la fin du texte';
  if (char === '\n') return 'un retour à la ligne';
  if (char === '\t') return 'une tabulation';
  if (char === ' ') return 'un espace';
  return `« ${char} »`;
};

class Parser {
  private pos = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  parse(): unknown {
    // Un BOM UTF-8 en tête est toléré par la plupart des outils mais pas par JSON.parse.
    if (this.text.charCodeAt(0) === 0xfeff) {
      throw new JsonSyntaxError('Caractère invisible (BOM) en début de texte', 0, 'Supprimez le premier caractère invisible.');
    }
    this.skipWhitespace();
    if (this.pos >= this.text.length) {
      throw new JsonSyntaxError('Le texte est vide', 0);
    }
    const value = this.parseValue();
    this.skipWhitespace();
    if (this.pos < this.text.length) {
      const char = this.text[this.pos];
      throw new JsonSyntaxError(
        `Contenu inattendu après la fin du JSON : ${describe(char)}`,
        this.pos,
        char === ',' || char === '{' || char === '['
          ? 'Plusieurs valeurs à la racine doivent être regroupées dans un tableau [ ... ].'
          : char === '}' || char === ']'
            ? 'Il y a une accolade / un crochet fermant en trop.'
            : undefined,
      );
    }
    return value;
  }

  private peek(): string | undefined {
    return this.text[this.pos];
  }

  private skipWhitespace(): void {
    while (this.pos < this.text.length) {
      const char = this.text[this.pos];
      if (WHITESPACE.has(char)) {
        this.pos++;
        continue;
      }
      if (char === '/' && (this.text[this.pos + 1] === '/' || this.text[this.pos + 1] === '*')) {
        throw new JsonSyntaxError('Commentaire non autorisé', this.pos, 'Le JSON n’accepte pas les commentaires // ou /* */ : supprimez-les.');
      }
      if (char === ' ' || char === '​') {
        throw new JsonSyntaxError(
          'Espace insécable ou caractère invisible',
          this.pos,
          'Ce caractère vient souvent d’un copier-coller (Word, e-mail…). Remplacez-le par un espace normal.',
        );
      }
      return;
    }
  }

  private parseValue(): unknown {
    const char = this.peek();
    switch (char) {
      case '{':
        return this.parseObject();
      case '[':
        return this.parseArray();
      case '"':
        return this.parseString();
      case 't':
        return this.parseLiteral('true', true);
      case 'f':
        return this.parseLiteral('false', false);
      case 'n':
        return this.parseLiteral('null', null);
      case undefined:
        throw new JsonSyntaxError('Fin du texte inattendue : une valeur est attendue', this.pos);
    }
    if (char === '-' || (char >= '0' && char <= '9')) {
      return this.parseNumber();
    }
    throw this.unexpectedValue();
  }

  private unexpectedValue(): JsonSyntaxError {
    const char = this.peek();
    if (char === "'") {
      return new JsonSyntaxError('Guillemet simple non autorisé', this.pos, 'Les chaînes JSON s’écrivent entre guillemets doubles : "texte".');
    }
    if (char !== undefined && TYPOGRAPHIC_QUOTES.has(char)) {
      return new JsonSyntaxError(
        `Guillemet typographique ${describe(char)} non autorisé`,
        this.pos,
        'Utilisez le guillemet droit " (souvent remplacé automatiquement par un traitement de texte).',
      );
    }
    if (char === '+' || char === '.') {
      return new JsonSyntaxError(`Nombre mal formé : ${describe(char)}`, this.pos, 'Écrivez par exemple 0.5 au lieu de .5, et 1 au lieu de +1.');
    }
    if (char === '}' || char === ']') {
      return new JsonSyntaxError(`Valeur attendue avant ${describe(char)}`, this.pos, 'Vérifiez qu’il n’y a pas une virgule en trop juste avant.');
    }
    const word = this.readWord();
    if (word && word in NON_JSON_LITERALS) {
      return new JsonSyntaxError(`Valeur « ${word} » inconnue en JSON`, this.pos, `Utilisez ${NON_JSON_LITERALS[word]} (en minuscules).`);
    }
    if (word) {
      return new JsonSyntaxError(`Valeur « ${word} » invalide`, this.pos, 'Si c’est du texte, entourez-le de guillemets doubles : "' + word + '".');
    }
    return new JsonSyntaxError(`Valeur attendue, mais ${describe(char)} trouvé`, this.pos);
  }

  private readWord(): string {
    const match = /^[A-Za-z_$][\w$-]*/.exec(this.text.slice(this.pos, this.pos + 64));
    return match ? match[0] : '';
  }

  private parseLiteral<T>(literal: string, value: T): T {
    if (this.text.startsWith(literal, this.pos)) {
      const after = this.text[this.pos + literal.length];
      if (after === undefined || !/[\w$]/.test(after)) {
        this.pos += literal.length;
        return value;
      }
    }
    throw this.unexpectedValue();
  }

  private parseNumber(): number {
    const start = this.pos;
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.pos));
    if (!match) {
      throw new JsonSyntaxError('Nombre mal formé', start, 'Un signe « - » doit être suivi d’un chiffre.');
    }
    this.pos += match[0].length;
    const next = this.peek();
    if (match[1] === '0' && next !== undefined && next >= '0' && next <= '9') {
      throw new JsonSyntaxError('Zéro non significatif interdit', start, 'Écrivez 7 et non 07 ; pour un code avec des zéros en tête, utilisez une chaîne "07".');
    }
    if (next === '.') {
      throw new JsonSyntaxError('Nombre mal formé', this.pos, 'Un point décimal doit être suivi d’au moins un chiffre.');
    }
    return Number(match[0]);
  }

  private parseString(): string {
    const start = this.pos;
    this.pos++; // guillemet ouvrant
    let result = '';
    while (true) {
      const char = this.text[this.pos];
      if (char === undefined) {
        throw new JsonSyntaxError('Chaîne non terminée', start, 'Il manque le guillemet double fermant ".');
      }
      if (char === '"') {
        this.pos++;
        return result;
      }
      if (char === '\n' || char === '\r') {
        throw new JsonSyntaxError(
          'Retour à la ligne dans une chaîne',
          this.pos,
          'Il manque probablement le guillemet fermant sur la ligne précédente. Pour un vrai saut de ligne dans le texte, écrivez \\n.',
        );
      }
      if (char < ' ') {
        throw new JsonSyntaxError('Caractère de contrôle non échappé dans une chaîne', this.pos, 'Pour une tabulation, écrivez \\t.');
      }
      if (char === '\\') {
        const escape = this.text[this.pos + 1];
        if (escape !== undefined && '"\\/bfnrt'.includes(escape)) {
          result += JSON.parse(`"\\${escape}"`) as string;
          this.pos += 2;
          continue;
        }
        if (escape === 'u' && /^[0-9a-fA-F]{4}$/.test(this.text.slice(this.pos + 2, this.pos + 6))) {
          result += String.fromCharCode(parseInt(this.text.slice(this.pos + 2, this.pos + 6), 16));
          this.pos += 6;
          continue;
        }
        throw new JsonSyntaxError(
          `Séquence d’échappement invalide : \\${escape ?? ''}`,
          this.pos,
          'Pour écrire un antislash, doublez-le : \\\\. Séquences valides : \\" \\\\ \\/ \\b \\f \\n \\r \\t \\uXXXX.',
        );
      }
      result += char;
      this.pos++;
    }
  }

  private parseArray(): unknown[] {
    const start = this.pos;
    this.pos++; // [
    const result: unknown[] = [];
    this.skipWhitespace();
    if (this.peek() === ']') {
      this.pos++;
      return result;
    }
    while (true) {
      this.skipWhitespace();
      if (this.peek() === ']') {
        throw new JsonSyntaxError('Virgule en trop avant « ] »', this.lastCommaBefore(this.pos), 'Supprimez la virgule après le dernier élément du tableau.');
      }
      result.push(this.parseValue());
      this.skipWhitespace();
      const char = this.peek();
      if (char === ',') {
        this.pos++;
        continue;
      }
      if (char === ']') {
        this.pos++;
        return result;
      }
      if (char === undefined) {
        throw new JsonSyntaxError('Tableau non fermé', start, 'Il manque le crochet fermant « ] ».');
      }
      if (char === '}') {
        throw new JsonSyntaxError('« } » trouvé à la place de « ] »', this.pos, 'Le tableau ouvert par « [ » doit être fermé par « ] ».');
      }
      throw new JsonSyntaxError(`Virgule manquante entre deux éléments du tableau (${describe(char)} trouvé)`, this.pos, 'Ajoutez une virgule « , » entre les éléments.');
    }
  }

  private parseObject(): Record<string, unknown> {
    const start = this.pos;
    this.pos++; // {
    const result: Record<string, unknown> = {};
    const seenKeys = new Set<string>();
    this.skipWhitespace();
    if (this.peek() === '}') {
      this.pos++;
      return result;
    }
    while (true) {
      this.skipWhitespace();
      const keyChar = this.peek();
      if (keyChar === '}') {
        throw new JsonSyntaxError('Virgule en trop avant « } »', this.lastCommaBefore(this.pos), 'Supprimez la virgule après la dernière propriété de l’objet.');
      }
      if (keyChar !== '"') {
        throw this.invalidKey(keyChar, start);
      }
      const keyStart = this.pos;
      const key = this.parseString();
      if (seenKeys.has(key)) {
        throw new JsonSyntaxError(`Clé « ${key} » en double dans le même objet`, keyStart, 'Chaque clé ne doit apparaître qu’une fois par objet ; la seconde écraserait silencieusement la première.');
      }
      seenKeys.add(key);
      this.skipWhitespace();
      const separator = this.peek();
      if (separator !== ':') {
        throw new JsonSyntaxError(
          `« : » attendu après la clé « ${key} », mais ${describe(separator)} trouvé`,
          this.pos,
          separator === '=' ? 'En JSON, une clé est séparée de sa valeur par « : » et non « = ».' : 'Format attendu : "cle": valeur.',
        );
      }
      this.pos++;
      this.skipWhitespace();
      result[key] = this.parseValue();
      this.skipWhitespace();
      const char = this.peek();
      if (char === ',') {
        this.pos++;
        continue;
      }
      if (char === '}') {
        this.pos++;
        return result;
      }
      if (char === undefined) {
        throw new JsonSyntaxError('Objet non fermé', start, 'Il manque l’accolade fermante « } ».');
      }
      if (char === ']') {
        throw new JsonSyntaxError('« ] » trouvé à la place de « } »', this.pos, 'L’objet ouvert par « { » doit être fermé par « } ».');
      }
      throw new JsonSyntaxError(
        `Virgule manquante entre deux propriétés (${describe(char)} trouvé)`,
        this.pos,
        char === ';' ? 'Le séparateur est la virgule « , » et non le point-virgule.' : 'Ajoutez une virgule « , » à la fin de la propriété précédente.',
      );
    }
  }

  private invalidKey(char: string | undefined, objectStart: number): JsonSyntaxError {
    if (char === undefined) {
      return new JsonSyntaxError('Objet non fermé', objectStart, 'Il manque l’accolade fermante « } ».');
    }
    if (char === "'") {
      return new JsonSyntaxError('Clé entre guillemets simples', this.pos, 'Les clés s’écrivent entre guillemets doubles : "cle".');
    }
    if (TYPOGRAPHIC_QUOTES.has(char)) {
      return new JsonSyntaxError(`Guillemet typographique ${describe(char)} non autorisé`, this.pos, 'Utilisez le guillemet droit ".');
    }
    const word = this.readWord();
    if (word) {
      return new JsonSyntaxError(`Clé « ${word} » sans guillemets`, this.pos, `Les clés doivent être entre guillemets doubles : "${word}".`);
    }
    if (char >= '0' && char <= '9' && /\d$/.test(this.text.slice(0, this.pos - 1))) {
      return new JsonSyntaxError(
        `Clé attendue, mais ${describe(char)} trouvé`,
        this.pos,
        'S’il s’agit d’un nombre décimal, le séparateur est le point : 12.5 et non 12,5.',
      );
    }
    if (char === ',') {
      return new JsonSyntaxError('Virgule en double', this.pos, 'Supprimez la virgule en trop.');
    }
    return new JsonSyntaxError(`Clé attendue (entre guillemets doubles), mais ${describe(char)} trouvé`, this.pos);
  }

  /** Pointe l'erreur "virgule en trop" sur la virgule elle-même plutôt que sur le crochet. */
  private lastCommaBefore(position: number): number {
    const index = this.text.lastIndexOf(',', position);
    return index >= 0 ? index : position;
  }
}

const locate = (text: string, offset: number): {line: number; column: number; excerpt: string} => {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  const lineStart = before.lastIndexOf('\n') + 1;
  const lineEndIndex = text.indexOf('\n', offset);
  const lineText = text.slice(lineStart, lineEndIndex === -1 ? undefined : lineEndIndex).replace(/\r$/, '');
  const column = offset - lineStart + 1;

  // Extrait de 80 caractères maximum autour de l'erreur, avec un curseur ^.
  const windowStart = Math.max(0, column - 1 - 40);
  const shown = lineText.slice(windowStart, windowStart + 80).replace(/\t/g, ' ');
  const prefix = windowStart > 0 ? '…' : '';
  const caret = ' '.repeat(prefix.length + column - 1 - windowStart) + '^';

  return {line, column, excerpt: `${prefix}${shown}\n${caret}`};
};

export const validateJson = (text: string): JsonValidationResult => {
  try {
    const value = new Parser(text).parse();
    return {ok: true, value};
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      return {ok: false, message: error.message, hint: error.hint, offset: error.offset, ...locate(text, error.offset)};
    }
    throw error;
  }
};
