import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TAB, nextTab, parseTab, tabHash } from "./tabs.ts";

test("hash dikenali dalam beberapa bentuk", () => {
  assert.equal(parseTab("#katalog"), "katalog");
  assert.equal(parseTab("#/rekomendasi"), "rekomendasi");
  assert.equal(parseTab("bantu"), "bantu");
  assert.equal(parseTab("#operator"), "operator");
  assert.equal(parseTab("#KATALOG"), "katalog");
  assert.equal(parseTab("#mitra"), "mitra");
});

test("kosong atau tak dikenal -> tab bawaan (Bantu Pilih)", () => {
  assert.equal(DEFAULT_TAB, "bantu");
  assert.equal(parseTab(""), "bantu");
  assert.equal(parseTab("#"), "bantu");
  assert.equal(parseTab("#admin"), "bantu");
});

test("tabHash adalah kebalikan parseTab", () => {
  for (const t of ["katalog", "rekomendasi", "bantu", "operator", "saya", "mitra"] as const) assert.equal(parseTab(tabHash(t)), t);
});

test("navigasi keyboard tab berputar dan mendukung Home/End", () => {
  assert.equal(nextTab("katalog", "ArrowLeft"), "mitra");
  assert.equal(nextTab("operator", "ArrowRight"), "saya");
  assert.equal(nextTab("saya", "ArrowRight"), "mitra");
  assert.equal(nextTab("bantu", "Home"), "katalog");
  assert.equal(nextTab("bantu", "End"), "mitra");
  assert.equal(nextTab("bantu", "Tab"), null);
});
