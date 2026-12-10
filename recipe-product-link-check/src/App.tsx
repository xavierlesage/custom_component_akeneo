import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {Button, CheckRoundIcon, DangerIcon, Helper, Link, SectionTitle} from 'akeneo-design-system';
import {
  FORBIDDEN_FAMILIES,
  INGREDIENT_COLUMN,
  INGREDIENTS_ENTITY,
  PRODUCT_LINK_COLUMN,
  RECIPE_FAMILY,
  STEP_ATTRIBUTES,
  TABLE_ATTRIBUTE,
} from './config.ts';
import {
  extractLinkedRows,
  findDisabledRows,
  findForbiddenRows,
  linkKey,
  type DisabledRow,
  type ForbiddenRow,
  type RowWithEntity,
  type TableValue,
} from './checkLinks.ts';
import {checkSteps, type StepsCheck} from './checkSteps.ts';
import {loadLinkedEntities} from './loadLinkedEntities.ts';
import {loadIngredientLabels} from './ingredientLabels.ts';

type LinksResult = {checked: number; unknown: number; forbidden: ForbiddenRow[]; disabled: DisabledRow[]};
type StepsResult = StepsCheck & {labels: Map<string, string>};

type State =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'not-applicable'}
  | {status: 'done'; links: LinksResult; steps: StepsResult};

const RED = '#d4604f';
const GREEN = '#67b373';
const GREY = '#a1a9b7';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const plural = (count: number, singular: string, pluralForm: string) => (count > 1 ? pluralForm : singular);

const currentProductUuid = (): string | null => {
  const context = globalThis.PIM.context;
  return 'product' in context && context.product ? context.product.uuid : null;
};

const Ok = ({children}: {children: ReactNode}) => (
  <div style={{color: GREEN, display: 'flex', alignItems: 'center', gap: 6}}>
    <CheckRoundIcon size={20} color={GREEN} />
    {children}
  </div>
);

const ErrorRow = ({children}: {children: ReactNode}) => (
  <div style={styles.row}>
    <DangerIcon size={20} color={RED} title="Incohérence" />
    <div>{children}</div>
  </div>
);

const formatSteps = (steps: number[]): string => {
  const sorted = [...steps].sort((a, b) => a - b);
  return sorted.length > 1 ? `Cité dans les étapes ${sorted.join(', ')}` : `Cité dans l’étape ${sorted[0]}`;
};

function App() {
  const uuid = currentProductUuid();
  const locale = globalThis.PIM.context.user.catalog_locale;
  const [state, setState] = useState<State>({status: 'loading'});

  const check = useCallback(async () => {
    if (uuid === null) return;
    setState({status: 'loading'});
    try {
      const product = (await globalThis.PIM.api.product_uuid_v1.get({uuid})) as unknown as {
        family?: string | null;
        values?: Record<string, TableValue[]>;
      };
      if (product.family !== RECIPE_FAMILY) {
        setState({status: 'not-applicable'});
        return;
      }
      const values = product.values ?? {};

      // 1. Familles interdites dans les produits liés.
      const rows = extractLinkedRows(values[TABLE_ATTRIBUTE], PRODUCT_LINK_COLUMN);
      // 2. Cohérence entre le tableau général et les étapes.
      const steps = checkSteps(values, TABLE_ATTRIBUTE, STEP_ATTRIBUTES, INGREDIENT_COLUMN);

      const [entities, labels] = await Promise.all([
        loadLinkedEntities(
          rows.map(row => row.link),
          locale,
        ),
        loadIngredientLabels(INGREDIENTS_ENTITY, [...steps.unusedInSteps, ...steps.missingFromMain].map(item => item.code), locale),
      ]);

      setState({
        status: 'done',
        links: {
          checked: rows.length,
          unknown: rows.filter(row => !entities.has(linkKey(row.link))).length,
          forbidden: findForbiddenRows(rows, entities, FORBIDDEN_FAMILIES),
          disabled: findDisabledRows(rows, entities),
        },
        steps: {...steps, labels},
      });
    } catch (error) {
      setState({status: 'error', message: errorMessage(error)});
    }
  }, [uuid, locale]);

  useEffect(() => {
    void check();
  }, [check]);

  if (uuid === null) {
    return <Helper level="info">Ce contrôle s’affiche uniquement sur la fiche d’un produit.</Helper>;
  }
  if (state.status === 'loading') return <p>Contrôle de la recette…</p>;
  if (state.status === 'error') return <Helper level="error">Impossible de contrôler la recette : {state.message}</Helper>;
  if (state.status === 'not-applicable') {
    return <Helper level="info">Ce contrôle ne concerne que les produits de la famille « Recette ».</Helper>;
  }

  const {links, steps} = state;
  const ingredientName = (code: string, title: string | null = null) => steps.labels.get(code) ?? title ?? code;
  const stepIssues = steps.unusedInSteps.length + steps.missingFromMain.length;

  const openProduct = (row: RowWithEntity) => {
    if (row.link.type === 'product') globalThis.PIM.navigate.internal(`#/enrich/product/${row.link.id}`);
  };

  return (
    <div style={{padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 12}}>
      <Summary issues={links.forbidden.length + links.disabled.length + stepIssues} />

      {/* Section 1 : produits liés */}
      <SectionTitle>
        <SectionTitle.Title level="secondary">Produits liés aux ingrédients</SectionTitle.Title>
      </SectionTitle>
      {links.forbidden.length === 0 ? (
        <Ok>
          {links.checked === 0
            ? 'Aucun produit lié dans les ingrédients.'
            : `Aucun produit lié d’une famille interdite (${links.checked} ${plural(links.checked, 'lien contrôlé', 'liens contrôlés')}).`}
        </Ok>
      ) : (
        <>
          <Helper level="error">
            {links.forbidden.length} {plural(links.forbidden.length, 'ingrédient est lié', 'ingrédients sont liés')} à un produit
            d’une famille interdite. Remplacez le produit lié dans l’attribut « Ingrédients », puis enregistrez.
          </Helper>
          {links.forbidden.map(row => (
            <ErrorRow key={`${row.locale}|${row.scope}|${row.rowNumber}`}>
              <div>
                <strong>
                  Ligne {row.rowNumber} · {row.ingredient}
                </strong>
                {(row.locale || row.scope) && (
                  <span style={{color: GREY}}> ({[row.locale, row.scope].filter(Boolean).join(' · ')})</span>
                )}
              </div>
              <div>
                Produit lié :{' '}
                {row.link.type === 'product' ? <Link onClick={() => openProduct(row)}>{row.entity.label}</Link> : row.entity.label}
              </div>
              <div style={{color: RED}}>Famille : {row.entity.familyLabel ?? row.entity.family}</div>
            </ErrorRow>
          ))}
        </>
      )}
      {links.unknown > 0 && (
        <p style={{color: GREY, margin: 0}}>
          {links.unknown} produit(s) lié(s) introuvable(s) ou non visible(s) avec vos droits : non contrôlé(s).
        </p>
      )}

      {/* Section 2 : produits liés désactivés */}
      <SectionTitle>
        <SectionTitle.Title level="secondary">Alerte sur produits désactivés</SectionTitle.Title>
      </SectionTitle>
      {links.disabled.length === 0 ? (
        <Ok>{links.checked === 0 ? 'Aucun produit lié dans les ingrédients.' : 'Aucun produit lié désactivé.'}</Ok>
      ) : (
        <>
          <Helper level="error">
            {links.disabled.length} {plural(links.disabled.length, 'ingrédient est lié', 'ingrédients sont liés')} à un produit
            désactivé dans le PIM. Remplacez le produit lié dans l’attribut « Ingrédients », ou réactivez le produit.
          </Helper>
          {links.disabled.map(row => (
            <ErrorRow key={`disabled|${row.locale}|${row.scope}|${row.rowNumber}`}>
              <div>
                <strong>
                  Ligne {row.rowNumber} · {row.ingredient}
                </strong>
                {(row.locale || row.scope) && (
                  <span style={{color: GREY}}> ({[row.locale, row.scope].filter(Boolean).join(' · ')})</span>
                )}
              </div>
              <div>
                Produit lié : <Link onClick={() => openProduct(row)}>{row.entity.label}</Link>
              </div>
              <div style={{color: RED}}>Produit désactivé</div>
            </ErrorRow>
          ))}
        </>
      )}

      {/* Section 3 : ingrédients et étapes */}
      <SectionTitle>
        <SectionTitle.Title level="secondary">Ingrédients et étapes</SectionTitle.Title>
      </SectionTitle>
      {!steps.hasSteps ? (
        <Helper level="warning">Aucun ingrédient n’est renseigné dans les étapes : la cohérence ne peut pas être vérifiée.</Helper>
      ) : stepIssues === 0 ? (
        <Ok>
          Les {steps.mainCount} {plural(steps.mainCount, 'ingrédient du tableau général est utilisé', 'ingrédients du tableau général sont utilisés')}{' '}
          dans les étapes, et les étapes ne citent aucun autre ingrédient.
        </Ok>
      ) : (
        <>
          {steps.unusedInSteps.length > 0 && (
            <>
              <Helper level="error">
                {steps.unusedInSteps.length}{' '}
                {plural(steps.unusedInSteps.length, 'ingrédient du tableau général n’est utilisé', 'ingrédients du tableau général ne sont utilisés')}{' '}
                dans aucune étape. Ajoutez-les à l’étape concernée, ou retirez-les du tableau « Ingrédients ».
              </Helper>
              {steps.unusedInSteps.map(ingredient => (
                <ErrorRow key={`unused|${ingredient.code}`}>
                  <strong>{ingredientName(ingredient.code, ingredient.title)}</strong>
                  <div style={{color: GREY}}>
                    Tableau « Ingrédients », {plural(ingredient.rowNumbers.length, 'ligne', 'lignes')} {ingredient.rowNumbers.join(', ')}
                  </div>
                  <div style={{color: RED}}>Utilisé dans aucune étape</div>
                </ErrorRow>
              ))}
            </>
          )}
          {steps.missingFromMain.length > 0 && (
            <>
              <Helper level="error">
                {steps.missingFromMain.length}{' '}
                {plural(steps.missingFromMain.length, 'ingrédient cité dans les étapes est absent', 'ingrédients cités dans les étapes sont absents')}{' '}
                du tableau général. Ajoutez-les au tableau « Ingrédients », ou retirez-les des étapes.
              </Helper>
              {steps.missingFromMain.map(ingredient => (
                <ErrorRow key={`missing|${ingredient.code}`}>
                  <strong>{ingredientName(ingredient.code)}</strong>
                  <div style={{color: GREY}}>{formatSteps(ingredient.steps)}</div>
                  <div style={{color: RED}}>Absent du tableau « Ingrédients »</div>
                </ErrorRow>
              ))}
            </>
          )}
        </>
      )}

      <div style={{marginTop: 8}}>
        <p style={{color: GREY, margin: '0 0 6px'}}>Le contrôle porte sur la version enregistrée du produit.</p>
        <Button level="tertiary" ghost size="small" onClick={() => void check()}>
          Revérifier
        </Button>
      </div>
    </div>
  );
}

const Summary = ({issues}: {issues: number}) =>
  issues === 0 ? (
    <Helper level="success">Aucune incohérence détectée sur cette recette.</Helper>
  ) : (
    <Helper level="error">
      {issues} {plural(issues, 'incohérence détectée', 'incohérences détectées')} sur cette recette.
    </Helper>
  );

const styles = {
  row: {
    display: 'flex',
    gap: 8,
    alignItems: 'flex-start',
    borderBottom: '1px solid #f0f1f3',
    paddingBottom: 10,
  },
} as const;

export default App;
