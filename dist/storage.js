import { normalizeVoice } from './voices.js';

// Three-way merge for already validated version-1 saves. Explicit imports and
// resets use the caller's replacement flow; this preserves concurrent edits.
const changedValue = (base, local, remote) => local !== base ? local : remote;
const sameRecord = (first, second) => Boolean(first && second &&
  first.completedAt === second.completedAt && first.mode === second.mode);
const copyRecord = record => ({ completedAt: record.completedAt, mode: record.mode });

function mergeCompleted(base, local, remote) {
  const completed = {};
  const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);
  for (const id of ids) {
    const original = base[id], localRecord = local[id], remoteRecord = remote[id];
    if (localRecord && remoteRecord) {
      // ISO timestamps in validated saves sort chronologically. On a tie the
      // local record wins, keeping the operation deterministic.
      completed[id] = copyRecord(localRecord.completedAt <= remoteRecord.completedAt ? localRecord : remoteRecord);
    } else if (localRecord) {
      // A remote deletion wins over an unchanged old record, but must not
      // discard a genuinely new or changed completion from this tab.
      if (!sameRecord(localRecord, original)) completed[id] = copyRecord(localRecord);
    } else if (remoteRecord) {
      // Apply the same rule when the local branch contains the deletion.
      if (!sameRecord(remoteRecord, original)) completed[id] = copyRecord(remoteRecord);
    }
  }
  return completed;
}

/** Merge three validated saves without mutating or sharing their objects. */
export function mergeConcurrentState(base, local, remote) {
  return {
    version: local.version,
    activeProfile: local.activeProfile,
    profiles: local.profiles.map(localProfile => {
      const baseProfile = base.profiles.find(profile => profile.id === localProfile.id);
      const remoteProfile = remote.profiles.find(profile => profile.id === localProfile.id);
      return {
        id: localProfile.id,
        name: changedValue(baseProfile.name, localProfile.name, remoteProfile.name),
        age: changedValue(baseProfile.age, localProfile.age, remoteProfile.age),
        completed: mergeCompleted(baseProfile.completed, localProfile.completed, remoteProfile.completed)
      };
    }),
    settings: {
      sound: changedValue(base.settings.sound, local.settings.sound, remote.settings.sound),
      rate: changedValue(base.settings.rate, local.settings.rate, remote.settings.rate),
      voice: changedValue(normalizeVoice(base.settings.voice), normalizeVoice(local.settings.voice), normalizeVoice(remote.settings.voice))
    }
  };
}
