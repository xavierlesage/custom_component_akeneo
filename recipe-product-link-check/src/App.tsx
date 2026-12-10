import {useCallback, useEffect, useState} from 'react';
import {Button, CheckRoundIcon, DangerIcon, Helper, Link} from 'akeneo-design-system';
import {FORBIDDEN_FAMILIES, PRODUCT_LINK_COLUMN, RECIPE_FAMILY, TABLE_ATTRIBUTE} from './config.ts';
import {extractLinkedRows, findForbiddenRows, linkKey, type ForbiddenRow, type TableValue} from './checkLinks.ts';
import {loadLinkedEntities} from './loadLinkedEntities.ts';

type State =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'not-applicable'}
  | {status: 'done'; checked: number; unknown: number; forbidden: ForbiddenRow[]};

const RED = '#d4604f';
const GREEN = '#67b373';
const GREY = '#a1a9b7';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const currentProductUuid = (): string | null => {
  const context = globalThis.PIM.context;
  return 'product' in context && context.product ? context.product.uuid : null;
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
      const rows = extractLinkedRows(product.values?.[TABLE_ATTRIBUTE], PRODUCT_LINK_COLUMN);
      const entities = await loadLinkedEntities(
        rows.map(row => row.link),
        locale,
      );
      setState({
        status: 'done',
        checked: rows.length,
        unknown: rows.filter(row => !entities.has(linkKey(row.link))).length,
        forbidden: findForbiddenRows(rows, entities, FORBIDDEN_FAMILIES),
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

  const openProduct = (row: ForbiddenRow) => {
    if (row.link.type === 'product') globalThis.PIM.navigate.internal(`#/enrich/product/${row.link.id}`);
  };

  return (
    <div style={{padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 12}}>
      {state.status === 'loading' && <p>Contrôle des produits liés…</p>}

      {state.status === 'error' && <Helper level="error">Impossible de contrôler les produits liés : {state.message}</Helper>}

      {state.status === 'not-applicable' && (
        <Helper level="info">Ce contrôle ne concerne que les produits de la famille « Recette ».</Helper>
      )}

      {state.status === 'done' && state.forbidden.length === 0 && (
        <div style={{color: GREEN, display: 'flex', alignItems: 'center', gap: 6}}>
          <CheckRoundIcon size={20} color={GREEN} />
          {state.checked === 0
            ? 'Aucun produit lié dans les ingrédients.'
            : `Aucun produit lié interdit (${state.checked} lien${state.checked > 1 ? 's' : ''} contrôlé${state.checked > 1 ? 's' : ''}).`}
        </div>
      )}

      {state.status === 'done' && state.forbidden.length > 0 && (
        <>
          <Helper level="error">
            {state.forbidden.length} ingrédient{state.forbidden.length > 1 ? 's sont liés' : ' est lié'} à un produit d’une famille
            interdite. Remplacez le produit lié dans l’attribut « Ingrédients », puis enregistrez.
          </Helper>
          {state.forbidden.map(row => (
            <div key={`${row.locale}|${row.scope}|${row.rowNumber}`} style={styles.row}>
              <DangerIcon size={20} color={RED} title="Famille interdite" />
              <div>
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
                  {row.link.type === 'product' ? (
                    <Link onClick={() => openProduct(row)}>{row.entity.label}</Link>
                  ) : (
                    row.entity.label
                  )}
                </div>
                <div style={{color: RED}}>Famille : {row.entity.familyLabel ?? row.entity.family}</div>
              </div>
            </div>
          ))}
        </>
      )}

      {state.status === 'done' && state.unknown > 0 && (
        <p style={{color: GREY}}>
          {state.unknown} produit(s) lié(s) introuvable(s) ou non visible(s) avec vos droits : non contrôlé(s).
        </p>
      )}

      {state.status !== 'loading' && state.status !== 'not-applicable' && (
        <div>
          <p style={{color: GREY, margin: '0 0 6px'}}>Le contrôle porte sur la version enregistrée du produit.</p>
          <Button level="tertiary" ghost size="small" onClick={() => void check()}>
            Revérifier
          </Button>
        </div>
      )}
    </div>
  );
}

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
