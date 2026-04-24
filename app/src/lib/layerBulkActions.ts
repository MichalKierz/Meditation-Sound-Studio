import type { Layer, Session } from "../types/session";

export type LayerBulkAction =
  | "enable_visible"
  | "disable_visible"
  | "mute_visible"
  | "unmute_visible"
  | "solo_visible_only"
  | "clear_visible_solo"
  | "bypass_visible"
  | "restore_visible";

export function applyLayerBulkAction(
  session: Session,
  layerIds: string[],
  action: LayerBulkAction,
) {
  const targetIds = new Set(layerIds);
  if (targetIds.size === 0) {
    return session;
  }

  switch (action) {
    case "enable_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.enabled ? layer : { ...layer, enabled: true }
      );
    case "disable_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.enabled ? { ...layer, enabled: false } : layer
      );
    case "mute_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.mute ? layer : { ...layer, mute: true }
      );
    case "unmute_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.mute ? { ...layer, mute: false } : layer
      );
    case "solo_visible_only":
      return updateAllLayers(session, (layer) => {
        const nextSolo = targetIds.has(layer.id);
        return layer.solo === nextSolo ? layer : { ...layer, solo: nextSolo };
      });
    case "clear_visible_solo":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.solo ? { ...layer, solo: false } : layer
      );
    case "bypass_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.bypass ? layer : { ...layer, bypass: true }
      );
    case "restore_visible":
      return updateTargetedLayers(session, targetIds, (layer) =>
        layer.bypass ? { ...layer, bypass: false } : layer
      );
  }
}

function updateTargetedLayers(
  session: Session,
  targetIds: Set<string>,
  recipe: (layer: Layer) => Layer,
) {
  return updateLayers(session, (layer) => (targetIds.has(layer.id) ? recipe(layer) : layer));
}

function updateAllLayers(session: Session, recipe: (layer: Layer) => Layer) {
  return updateLayers(session, recipe);
}

function updateLayers(session: Session, recipe: (layer: Layer) => Layer) {
  let changed = false;

  const layers = session.layers.map((layer) => {
    const nextLayer = recipe(layer);
    if (nextLayer !== layer) {
      changed = true;
    }

    return nextLayer;
  });

  return changed ? { ...session, layers } : session;
}
