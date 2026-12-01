import { ArrowLeft, RotateCcw, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { IbpItem } from "./api/ibp.ts";
import { ItemsView } from "./components/ItemsView.tsx";
import { ViewToggle } from "./components/ViewToggle.tsx";
import { durationDays } from "./domain/unlimited.ts";
import { rupiah } from "./format.ts";
import { niceOperator } from "./presentation/operator.ts";
import type { Entry, View } from "./view.ts";
import { compareBadge, findUnlimitedOption, getRecommendations, type Answers } from "./wizard/engine.ts";

type Key = keyof Answers;
interface Option { value: string; label: string; hint?: string; unsure?: boolean }
interface Step { key: Key; question: string; options: Option[] }

const UNSURE: Option = { value: "tidak_yakin", label: "Tidak yakin", unsure: true };


function buildSteps(operators: string[]): Step[] {
  return [
    {
      key: "operator",
      question: "Apa operator selulermu?",
      options: operators.map((o) => ({ value: o, label: niceOperator(o) })),
    },
    {
      key: "phone",
      question: "Kamu hafal nomor HP-mu dan bersedia mengisinya?",
      options: [
        { value: "ya", label: "Ya, bersedia", hint: "semua jenis paket" },
        { value: "tidak", label: "Tidak", hint: "voucher & kuota elektrik" },
      ],
    },
    {
      key: "hotspot",
      question: "Kuotanya mau di-hotspot / tethering?",
      options: [{ value: "ya", label: "Ya" }, { value: "tidak", label: "Tidak" }, UNSURE],
    },
    {
      key: "duration",
      question: "Butuh untuk durasi berapa lama?",
      options: [
        { value: "1", label: "1 hari" },
        { value: "2-3", label: "2-3 hari" },
        { value: "7+", label: "Seminggu / bulanan" },
        UNSURE,
      ],
    },
    {
      key: "usage",
      question: "Perkiraan pemakaian harianmu?",
      options: [
        { value: "ringan", label: "Ringan", hint: "< 2 GB" },
        { value: "sedang", label: "Sedang", hint: "2-5 GB" },
        { value: "berat", label: "Berat", hint: "> 5 GB" },
        UNSURE,
      ],
    },
    {
      key: "budget",
      question: "Maksimal anggaran tunai saat ini?",
      options: [
        { value: "lt10", label: "Di bawah Rp 10.000" },
        { value: "10-20", label: "Rp 10.000 - Rp 20.000" },
        { value: "gt20", label: "Di atas Rp 20.000" },
        UNSURE,
      ],
    },
    {
      key: "priority",
      question: "Apa prioritas utamamu?",
      options: [
        { value: "cheapest", label: "Hemat bayar tunai" },
        { value: "best_value", label: "Kuota melimpah", hint: "rate hemat" },
        UNSURE,
      ],
    },
  ];
}

export function Wizard({ items, view, onViewChange }: { items: IbpItem[]; view: View; onViewChange: (v: View) => void }) {
  const operators = useMemo(() => [...new Set(items.map((i) => i.operator))].sort(), [items]);
  const steps = useMemo(() => buildSteps(operators), [operators]);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [step, setStep] = useState(0);

  const done = step >= steps.length;
  const result = useMemo(
    () =>
      done
        ? {
            main: getRecommendations(items, answers as Answers),
            // Opsi tambahan, bukan pertanyaan: hanya muncul bila ada paket unlimited yang lolos filter yang sama.
            unlimited: findUnlimitedOption(items, answers as Answers),
          }
        : null,
    [done, items, answers],
  );

  const choose = (key: Key, value: string) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    setStep((s) => s + 1);
  };
  const reset = () => {
    setAnswers({});
    setStep(0);
  };

  if (!done) {
    const s = steps[step];
    return (
      <section className="wiz">
        <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
          <div style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <p className="step-no">Pertanyaan {step + 1} dari {steps.length}</p>
        <h2 className="q">{s.question}</h2>
        <div className="opts">
          {s.options.map((o) => (
            <button
              key={o.value}
              className={`opt${o.unsure ? " unsure" : ""}${answers[s.key] === o.value ? " picked" : ""}`}
              onClick={() => choose(s.key, o.value)}
            >
              <span>{o.label}</span>
              {o.hint && <small>{o.hint}</small>}
            </button>
          ))}
        </div>
        {step > 0 && <button className="tbtn back" onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden />Kembali</button>}
      </section>
    );
  }

  const { main: r, unlimited } = result!;
  const a = answers as Answers;
  const label = (k: Key) => steps.find((s) => s.key === k)!.options.find((o) => o.value === a[k])?.label ?? "-";

  const entries: Entry[] = [];
  if (r.primary) {
    entries.push({
      item: r.primary.item,
      rows: ["kuota", "masa"],
      showType: true,
      showPricePerGb: true,
      highlight: { text: a.priority === "cheapest" ? "Pilihan Hemat Tunai" : "Paling Pas Dengan Kebutuhanmu", tone: "main" },
    });
    if (r.secondary) {
      entries.push({
        item: r.secondary.item,
        rows: ["kuota", "masa"],
      showType: true,
        showPricePerGb: true,
        highlight: { text: compareBadge(r.primary, r.secondary, rupiah), tone: "alt" },
      });
    }
  }
  if (unlimited) {
    const d = durationDays(unlimited.item);
    entries.push({
      item: unlimited.item,
      rows: ["kuota", "masa"],
      showType: true,
      note: d ? `≈ ${rupiah(unlimited.item.price / d)} per hari` : undefined,
      highlight: { text: "Mau unlimited? Opsi untukmu", tone: "unl" },
    });
  }

  return (
    <section className="wiz wide">
      <div className="bar">
        <h2 className="q">Rekomendasi untukmu</h2>
        <ViewToggle view={view} onChange={onViewChange} />
      </div>
      <p className="summary">{steps.map((s) => label(s.key)).join(" · ")}</p>
      {!r.primary && (
        <p className="state">{r.message} Coba ubah jawabanmu, misalnya anggaran atau durasi.</p>
      )}
      {entries.length > 0 && <ItemsView view={view} entries={entries} />}
      {entries.length > 0 && <p className="summary">Kuota bersyarat dihitung penuh. Dukungan hotspot diperkirakan dari nama paket, bukan jaminan operator. Untuk unlimited, cek FUP dan ketentuan pemakaian sebelum membeli.</p>}
      <div className="wiz-actions">
        <button className="tbtn" onClick={() => setStep(steps.length - 1)}><Undo2 size={16} aria-hidden />Ubah jawaban terakhir</button>
        <button className="btn ghost" onClick={reset}><RotateCcw size={15} aria-hidden />Mulai lagi</button>
      </div>
    </section>
  );
}
