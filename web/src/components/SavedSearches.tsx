import { useEffect, useState } from "react";
import { SavedSearch, SearchFilters } from "../lib/types";

const STORAGE_KEY = "govdealfinder.savedSearches";

function loadSavedSearches(): SavedSearch[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedSearch[]) : [];
  } catch {
    console.warn("Failed to parse saved searches");
    return [];
  }
}

function persist(searches: SavedSearch[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(searches));
}

interface Props {
  onRun: (filters: SearchFilters) => void;
  pendingSave: SearchFilters | null;
  onSaveHandled: () => void;
}

export function SavedSearches({ onRun, pendingSave, onSaveHandled }: Props) {
  const [searches, setSearches] = useState<SavedSearch[]>(loadSavedSearches);
  const [nameDraft, setNameDraft] = useState("");

  useEffect(() => {
    if (pendingSave) setNameDraft("");
  }, [pendingSave]);

  function confirmSave() {
    if (!pendingSave) return;
    const next = [
      ...searches,
      { id: crypto.randomUUID(), name: nameDraft || "Untitled search", filters: pendingSave, createdAt: new Date().toISOString() },
    ];
    setSearches(next);
    persist(next);
    onSaveHandled();
  }

  function remove(id: string) {
    const next = searches.filter((s) => s.id !== id);
    setSearches(next);
    persist(next);
  }

  return (
    <div className="saved-searches">
      <h3>Saved Searches</h3>

      {pendingSave && (
        <div className="saved-searches__save-dialog">
          <p>Give this search a name to easily run it again later.</p>
          <input
            autoFocus
            placeholder="Search Name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
          />
          <div>
            <button onClick={confirmSave}>Save this search</button>
            <button className="secondary" onClick={onSaveHandled}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {searches.length === 0 ? (
        <p className="state-message">No saved searches yet</p>
      ) : (
        <ul>
          {searches.map((s) => (
            <li key={s.id}>
              <button className="link" onClick={() => onRun(s.filters)}>
                {s.name}
              </button>
              <button className="link link--danger" onClick={() => remove(s.id)}>
                Delete Search
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
