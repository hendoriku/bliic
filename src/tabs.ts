// Tautan langsung ke tab lewat bagian "#" pada URL, mis. https://bliic.diofis.net/#katalog
// Hash dipilih (bukan path) karena situs statis di GitHub Pages tidak punya routing sisi server,
// dan hash tidak memuat ulang halaman, juga aman di aplikasi Android (Capacitor).
export const TABS = ["katalog", "rekomendasi", "bantu", "operator", "saya", "mitra"] as const;
export type Tab = (typeof TABS)[number];
export const DEFAULT_TAB: Tab = "bantu";

/** "#katalog", "#/katalog", "katalog" -> "katalog". Nilai tak dikenal -> tab bawaan. */
export function parseTab(hash: string): Tab {
  const key = hash.replace(/^#\/?/, "").trim().toLowerCase();
  return (TABS as readonly string[]).includes(key) ? (key as Tab) : DEFAULT_TAB;
}

export const tabHash = (tab: Tab): string => `#${tab}`;

/** Keyboard navigation for horizontal tabs; activation follows focus. */
export function nextTab(tab: Tab, key: string): Tab | null {
  const index = TABS.indexOf(tab);
  switch (key) {
    case "ArrowLeft": return TABS[(index + TABS.length - 1) % TABS.length];
    case "ArrowRight": return TABS[(index + 1) % TABS.length];
    case "Home": return TABS[0];
    case "End": return TABS[TABS.length - 1];
    default: return null;
  }
}
