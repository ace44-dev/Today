import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { TaskAssignee } from "../services/tasksApi";
import { inputClass } from "./ui";

const ROLE_ORDER = ["head_manager", "chief_accountant", "head_teacher", "manager", "teacher", "examiner", "accountant", "hr", "support_teacher", "yurist", "author", "publisher", "warehouse", "branch", "superadmin"];
const fold = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const roleRank = (role: string) => { const index = ROLE_ORDER.indexOf(role); return index === -1 ? ROLE_ORDER.length : index; };

/**
 * Xodim tanlash: maydonni bossangiz qidiruv va oddiy ro'yxat ochiladi (ism va lavozim).
 * Strelkalar va Enter bilan ham ishlaydi. Ro'yxat oyna ichida joyida ochiladi (kesilib qolmasligi uchun).
 */
export default function AssigneePicker({ assignees, value, onChange, roleLabel }: {
  assignees: TaskAssignee[];
  value: string;
  onChange: (id: string) => void;
  roleLabel: (role: string) => string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selected = assignees.find((person) => String(person.id) === value);
  const matches = useMemo(() => {
    const term = fold(query);
    return assignees
      .filter((person) => !term || fold(`${person.fullName} ${roleLabel(person.role)}`).includes(term))
      .sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.fullName.localeCompare(b.fullName, "uz"));
  }, [assignees, query, roleLabel]);

  useEffect(() => { setCursor(0); }, [query]);
  useEffect(() => { itemRefs.current[cursor]?.scrollIntoView({ block: "nearest" }); }, [cursor]);

  function pick(person: TaskAssignee) {
    onChange(String(person.id));
    setOpen(false);
    setQuery("");
  }

  function onSearchKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") { event.preventDefault(); setCursor((current) => Math.min(matches.length - 1, current + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setCursor((current) => Math.max(0, current - 1)); }
    else if (event.key === "Enter") { event.preventDefault(); const person = matches[cursor]; if (person) pick(person); }
    else if (event.key === "Escape") { event.stopPropagation(); setOpen(false); }
  }

  return (
    <div>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { setOpen((current) => !current); window.setTimeout(() => searchRef.current?.focus(), 0); }}
        className={`${inputClass} mt-1 flex items-center gap-2 text-left`}
      >
        {selected
          ? <span className="min-w-0 flex-1 truncate"><b className="text-gray-900">{selected.fullName}</b> <span className="font-normal text-gray-500">· {roleLabel(selected.role)}</span></span>
          : <span className="flex-1 font-normal text-gray-400">Xodimni tanlang</span>}
        <ChevronDown size={18} className={`shrink-0 text-gray-400 transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white">
          <label className="relative block border-b border-gray-100">
            <span className="sr-only">Xodimni qidiriş</span>
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden />
            <input
              ref={searchRef}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={matches[cursor] ? `${listId}-${matches[cursor].id}` : undefined}
              className="w-full bg-transparent py-3 pl-11 pr-4 text-sm font-normal text-gray-900 outline-none placeholder:text-gray-400"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onSearchKey}
              placeholder="Ism yoki lavozim yozing"
              autoComplete="off"
              style={{ boxShadow: "none", outline: "none" }}
            />
          </label>
          <ul id={listId} role="listbox" aria-label="Xodimlar" className="max-h-56 overflow-y-auto">
            {matches.length === 0 && <li className="px-4 py-4 text-center text-sm font-normal text-gray-500">Heç kim topilmadi.</li>}
            {matches.map((person, index) => (
              <li key={person.id} role="presentation">
                <button
                  ref={(node) => { itemRefs.current[index] = node; }}
                  id={`${listId}-${person.id}`}
                  type="button"
                  role="option"
                  aria-selected={String(person.id) === value}
                  onClick={() => pick(person)}
                  onMouseEnter={() => setCursor(index)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition ${index === cursor ? "bg-gray-100" : ""}`}
                >
                  <span className="min-w-0 flex-1 truncate font-semibold text-gray-900">{person.fullName}</span>
                  <span className="shrink-0 text-xs font-normal text-gray-500">{roleLabel(person.role)}</span>
                  {String(person.id) === value && <Check size={15} className="shrink-0 text-green-600" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
