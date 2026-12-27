import { createContext, useContext } from "react";
import { isModuleSubdomain } from "../services/subdomains";

/** Varaq muharriri kimga ishlaydi: o'quvchi imtihonlari (muallif paneli) yoki xodim imtihonlari (HR paneli). */
export type AuthorScope = { audience: "student" | "staff"; base: string; readOnly?: boolean };

export const AuthorScopeContext = createContext<AuthorScope | null>(null);

/** Provider yo'q bo'lsa muallif paneli sozlamalari ishlatiladi. */
export function useAuthorScope(): AuthorScope {
  return useContext(AuthorScopeContext) ?? { audience: "student", base: isModuleSubdomain("author") ? "" : "/author" };
}
