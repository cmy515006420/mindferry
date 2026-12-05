// Merge incoming classified statements into the item list.
// - same fingerprint → same item (add source)
// - same slot, different value → newer wins; older becomes "superseded"; conflict flagged
import { fingerprint, newId, detectLang } from './text.mjs';

/**
 * @param {object[]} items  mutable item list (state.items)
 * @param {{text, slot, value, category, sensitivity, confidence, client, observedAt}} st
 * @param {string} now ISO time of this sync
 * @returns {{action: 'added'|'touched'|'updated'|'stale', item}}
 */
export function mergeStatement(items, st, now) {
  const fp = fingerprint(st.text);
  const at = st.observedAt || now;
  const live = items.filter((i) => i.status === 'active');

  const same = items.find((i) => i.fingerprint === fp && i.status !== 'deleted');
  if (same) {
    addSource(same, st.client, at);
    // A re-stated superseded fact that is newer than its replacement revives it.
    if (same.status === 'superseded' && same.slot) {
      const cur = live.find((i) => i.slot === same.slot);
      if (cur && at > cur.observedAt) {
        supersede(cur, same, now);
        same.status = 'active';
        same.supersededBy = null;
        same.observedAt = at;
        same.updatedAt = now;
        return { action: 'updated', item: same };
      }
    }
    return { action: 'touched', item: same };
  }

  const item = {
    id: newId('m'),
    text: st.text,
    lang: detectLang(st.text),
    slot: st.slot || null,
    value: st.value ?? null,
    category: st.category,
    sensitivity: st.sensitivity,
    confidence: st.confidence ?? 0.5,
    fingerprint: fp,
    sources: [],
    observedAt: at,
    createdAt: now,
    updatedAt: now,
    status: 'active',
    supersededBy: null,
    conflict: null,
    locked: false,
    userEdited: false,
  };
  addSource(item, st.client, at);

  if (item.slot) {
    const cur = live.find((i) => i.slot === item.slot);
    if (cur && cur.value !== item.value) {
      if (at >= cur.observedAt) {
        supersede(cur, item, now);
        items.push(item);
        return { action: 'updated', item };
      }
      // Incoming is older than what we know: keep it only as history.
      item.status = 'superseded';
      item.supersededBy = cur.id;
      items.push(item);
      return { action: 'stale', item };
    }
  }
  items.push(item);
  return { action: 'added', item };
}

function supersede(oldItem, newItem, now) {
  oldItem.status = 'superseded';
  oldItem.supersededBy = newItem.id;
  oldItem.updatedAt = now;
  newItem.conflict = {
    previousId: oldItem.id,
    previousText: oldItem.text,
    previousSources: oldItem.sources.map((s) => s.client),
    at: now,
    acknowledged: false,
  };
  // Keep the user's protection on the new value if they had locked the old one.
  if (oldItem.locked) newItem.locked = true;
}

function addSource(item, client, at) {
  if (!client) return;
  const s = item.sources.find((x) => x.client === client);
  if (s) { if (at > s.at) s.at = at; } else item.sources.push({ client, at });
}
