/**
 * The signed-in person's own sidebar: which items they hid (those are listed
 * in the topbar instead) and the order they put the rest in. Saved per person
 * (superadmin / staff, agency owner / staff, client) — see SidebarPreferenceService.
 */
export interface NavChild { label: string; href: string; soon?: boolean }
export interface NavEntry {
    key: string;            // stable id: a link's href, or "menu:<label>" for a dropdown
    type: 'link' | 'dropdown';
    icon: string;
    label: string;
    href?: string;
    exact?: boolean;
    children?: NavChild[];
}
export interface NavSection { title: string | null; entries: NavEntry[] }
export interface SidebarPrefs { hidden: string[]; order: string[] }

export const navKey = (e: { type: string; href?: string; label: string }) => (e.type === 'link' && e.href ? e.href : `menu:${e.label}`);

/** Each section's entries in the person's order (ones never ordered keep their place, after) */
export function orderSections(sections: NavSection[], order: string[]): NavSection[] {
    const rank = new Map(order.map((k, i) => [k, i]));
    return sections.map((s) => ({
        ...s,
        entries: s.entries
            .map((e, i) => ({ e, i }))
            .sort((a, b) => (rank.get(a.e.key) ?? 10000 + a.i) - (rank.get(b.e.key) ?? 10000 + b.i))
            .map(({ e }) => e),
    }));
}

/** What the sidebar shows (ordered, hidden ones left out, empty sections dropped) and what moves to the topbar */
export function applySidebarPrefs(sections: NavSection[], prefs?: SidebarPrefs | null) {
    const hidden = new Set(prefs?.hidden ?? []);
    const ordered = orderSections(sections, prefs?.order ?? []);
    return {
        visible: ordered.map((s) => ({ ...s, entries: s.entries.filter((e) => !hidden.has(e.key)) })).filter((s) => s.entries.length > 0),
        hidden: ordered.flatMap((s) => s.entries.filter((e) => hidden.has(e.key))),
    };
}
