// Whether the open song or project shows as unsaved (the • after its name
// in the title, and on the Save and File buttons). Pure: the project
// feature (src/features/project/index.js) gives it the facts.
//
// Unsaved means the project's file is behind what is open. But a project
// that saves itself (Settings › General › Save projects automatically)
// doesn't show it while its changes are safe in the last session, the
// journal kept beside it (src/features/project/last-session.js): while
// playing, the file itself waits for a pause, and opening the project after
// a crash brings those changes back. Not after a save by itself has failed:
// then the file isn't being kept up, and the • says so. Nor when what makes
// it unsaved is something the last session can't keep (its song, found
// somewhere else: only the sections are kept).

/**
 * @param {object} facts
 * @param {boolean} facts.dirty The project's file (or, for a song never saved, nothing) is behind what is open.
 * @param {boolean} facts.savesItself It is a project, and projects save themselves.
 * @param {boolean} facts.failed The last save by itself failed.
 * @param {boolean} facts.keepable What makes it unsaved is its sections, which the last session keeps.
 * @param {string | null} facts.kept What the last session holds in full, as dirtying state (null: not known to hold it).
 * @param {string | null} facts.now The dirtying state now.
 */
export function showsUnsaved({ dirty, savesItself, failed, keepable, kept, now }) {
  if (!dirty) return false;
  return !(savesItself && keepable && !failed && kept !== null && kept === now);
}
