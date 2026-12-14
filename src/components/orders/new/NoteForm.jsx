import { useEffect, useMemo, useState } from "react";
import { Package } from "lucide-react";
import { useQuickNotes, notesByIds } from "../../../queries/quickNotes";
import { ChoiceTile } from "../../ui/ChoiceTile";
import { Segmented } from "../../ui/Segmented";
import { Field } from "../../ui/Field";
import { SuggestionBar } from "../../notes/SuggestionBar";
import { useSuggestedNotes } from "../../notes/useSuggestedNotes";
import { replacePiece } from "../../../utils/noteSuggest";

const isBurmese = (text) => /[က-႟]/.test(text || "");
// Burmese: object + modifier ("ကြက်သွန်နီ မထည့်"); English: modifier + object ("No Onion").
const formatTasteNote = (label, level) =>
  !label || !level
    ? ""
    : isBurmese(label) || isBurmese(level)
      ? `${label} ${level}`
      : `${level} ${label}`;

const label = "mb-2 mt-4 text-xs font-semibold text-muted";

// An item's note: takeaway, toppings, taste, quick notes and a free note. Same note format as before.
const NoteForm = ({ id, item, onSave }) => {
  const { notes } = useQuickNotes();
  const [customNote, setCustomNote] = useState("");
  const [selectedCommonNotes, setSelectedCommonNotes] = useState([]);
  const [isTakeaway, setIsTakeaway] = useState(false);
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [tasteProfiles, setTasteProfiles] = useState({});

  const applicable = useMemo(
    () => (item?.quick_note_ids ? notesByIds(notes, item.quick_note_ids) : []),
    [item, notes],
  );
  const tasteCategories = useMemo(
    () => applicable.filter((s) => s.type === "radio"),
    [applicable],
  );
  const frequentNotes = useMemo(
    () => applicable.filter((s) => s.type === "multiple"),
    [applicable],
  );
  const availableExtras = useMemo(() => item?.extra_options || [], [item]);
  // Quick-note options and taste notes are chips already, so the bar never offers them.
  const chipNotes = useMemo(
    () => [
      ...frequentNotes.flatMap((n) => n.options || []),
      ...tasteCategories.flatMap((c) => (c.options || []).map((o) => formatTasteNote(c.label, o))),
    ],
    [frequentNotes, tasteCategories],
  );
  const suggestions = useSuggestedNotes({ value: customNote, menuItemId: item?.id, exclude: chipNotes });

  // Split the saved note back into its parts.
  useEffect(() => {
    if (!item) return;
    const parts = (item.note || "")
      .split(", ")
      .map((p) => p.trim())
      .filter(Boolean);
    setIsTakeaway(parts.includes("Takeaway"));
    const common = [];
    const tastes = Object.fromEntries(tasteCategories.map((c) => [c.id, null]));
    const custom = [];
    parts.forEach((part) => {
      if (part === "Takeaway") return;
      let matched = false;
      tasteCategories.forEach((cat) =>
        (cat.options || []).forEach((level) => {
          if (
            part === `${level} ${cat.label}` ||
            part === `${cat.label} ${level}`
          ) {
            tastes[cat.id] = level;
            matched = true;
          }
        }),
      );
      if (matched) return;
      if (frequentNotes.some((n) => n.options?.includes(part)))
        common.push(part);
      else custom.push(part);
    });
    setSelectedCommonNotes(common);
    setSelectedToppings((item.extras || []).map((e) => e.menu_item_id));
    setTasteProfiles(tastes);
    setCustomNote(custom.join(", "));
  }, [item, frequentNotes, tasteCategories]);

  const toggle = (setter) => (value) =>
    setter((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );

  const clearAll = () => {
    setSelectedToppings([]);
    setSelectedCommonNotes([]);
    setCustomNote("");
    setIsTakeaway(false);
    setTasteProfiles(
      Object.fromEntries(tasteCategories.map((c) => [c.id, null])),
    );
  };
  const hasChanges =
    selectedToppings.length > 0 ||
    selectedCommonNotes.length > 0 ||
    customNote.trim() !== "" ||
    isTakeaway ||
    Object.values(tasteProfiles).some((v) => v !== null);

  const save = (e) => {
    e.preventDefault();
    const combined = [];
    if (isTakeaway) combined.push("Takeaway");
    tasteCategories.forEach(
      (cat) =>
        tasteProfiles[cat.id] &&
        combined.push(formatTasteNote(cat.label, tasteProfiles[cat.id])),
    );
    combined.push(...selectedCommonNotes);
    if (customNote.trim()) combined.push(customNote.trim());
    // Extras are sent as lines, so their names never go into the note.
    const extras = availableExtras
      .filter((x) => selectedToppings.includes(x.id))
      .map((x) => ({
        menu_item_id: x.id,
        name_burmese: x.name_burmese,
        unit_price: x.unit_price,
        quantity:
          item.extras?.find((l) => l.menu_item_id === x.id)?.quantity || 1,
      }));
    onSave({ note: combined.join(", "), extras });
  };

  return (
    <form id={id} onSubmit={save}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold leading-snug">{item?.name_burmese}</p>
          {item?.name_english && (
            <p className="text-sm text-muted">{item.name_english}</p>
          )}
        </div>
        <button
          type="button"
          aria-pressed={isTakeaway}
          onClick={() => setIsTakeaway((t) => !t)}
          className={`press flex h-10 flex-none items-center gap-1.5 rounded-field px-3 text-sm ${
            isTakeaway
              ? "bg-primary text-primary-content font-semibold"
              : "border border-base-300"
          }`}
        >
          <Package className="size-4" aria-hidden />
          Takeaway
        </button>
      </div>

      {availableExtras.length > 0 && (
        <>
          <p className={label}>Toppings / sides</p>
          <div className="flex flex-wrap gap-2">
            {availableExtras.map((x) => {
              const name = x.name_burmese || x.name_english;
              if (!name) return null;
              return (
                <ChoiceTile
                  key={x.id}
                  selected={selectedToppings.includes(x.id)}
                  onToggle={() => toggle(setSelectedToppings)(x.id)}
                >
                  {name}
                  {x.unit_price > 0 && (
                    <span className="text-xs opacity-75">+฿{x.unit_price}</span>
                  )}
                </ChoiceTile>
              );
            })}
          </div>
        </>
      )}

      {tasteCategories.length > 0 && (
        <>
          <p className={label}>Taste</p>
          <div className="space-y-2">
            {tasteCategories.map((cat) => (
              <div key={cat.id} className="flex items-center gap-3">
                <span className="w-20 flex-none text-sm">{cat.label}</span>
                <Segmented
                  className="flex-1"
                  options={(cat.options || []).map((o) => ({
                    value: o,
                    label: o,
                  }))}
                  value={tasteProfiles[cat.id]}
                  onChange={(v) =>
                    setTasteProfiles((p) => ({
                      ...p,
                      [cat.id]: p[cat.id] === v ? null : v,
                    }))
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}

      {frequentNotes.map((n) => (
        <div key={n.id}>
          <p className={label}>{n.label}</p>
          <div className="flex flex-wrap gap-2">
            {(n.options || []).map((o) => (
              <ChoiceTile
                key={o}
                selected={selectedCommonNotes.includes(o)}
                onToggle={() => toggle(setSelectedCommonNotes)(o)}
              >
                {o}
              </ChoiceTile>
            ))}
          </div>
        </div>
      ))}

      <Field
        label="Other note"
        className="mt-4"
        value={customNote}
        onChange={(e) => setCustomNote(e.target.value)}
      />
      <SuggestionBar
        suggestions={suggestions}
        value={customNote}
        onPick={(t) => setCustomNote(replacePiece(customNote, t))}
        className="-mt-1 mb-3"
      />
      {hasChanges && (
        <button
          type="button"
          onClick={clearAll}
          className="press text-sm font-medium text-secondary"
        >
          Clear all
        </button>
      )}
    </form>
  );
};

export default NoteForm;
