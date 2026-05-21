"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Aperçu et modification de la tarification.
 *
 * Deux opérations :
 *   1. Aperçu (GET /api/admin/products/[id]/pricing?...)
 *      Lecture pure. Calcule un prix hypothétique avec les valeurs du
 *      formulaire. Aucune écriture en base, aucune ligne d'audit.
 *   2. Enregistrer et recalculer (POST /api/admin/products/[id]/pricing)
 *      Transaction atomique : écrit les valeurs du formulaire sur le produit,
 *      recalcule le prix, ajoute une ligne d'audit. Rafraîchit la page.
 *
 * UX :
 *   - Les montants sont en CHF (décimal). Conversion en centimes côté client
 *     au moment de l'envoi. Le contrat API reste en centimes.
 *   - Le taux de marge est en pourcentage (décimal permis, p. ex. 12.5).
 *     Conversion en points de base côté client. L'API reste en bps.
 *   - Laisser un champ vide pour conserver la valeur actuelle du produit.
 *   - Taper le mot "null" pour effacer le prix soldé (le passer à null).
 */

type Props = {
  productId: string;
  currency: string;
  initialBasePriceCents: number;
  initialDiscountPriceCents: number | null;
  initialMarginRateBps: number;
};

type PreviewResult = {
  basePriceCents: number;
  discountPriceCents: number | null;
  marginRateBps: number;
  finalCents: number;
  marginAppliedBps: number;
  wasDiscounted: boolean;
  currency: string;
};

export function PricingPreview(props: Props) {
  const router = useRouter();

  // Les valeurs du formulaire sont des chaînes pour préserver la différence
  // entre "vide" et "0". Vide = conserver la valeur actuelle. "null" = forcer
  // à null (uniquement pour le prix soldé).
  const [basePriceChf, setBasePriceChf] = useState<string>("");
  const [discountPriceChf, setDiscountPriceChf] = useState<string>("");
  const [marginRatePct, setMarginRatePct] = useState<string>("");

  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");

  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveFlash, setSaveFlash] = useState<string | null>(null);

  async function runPreview() {
    setPreviewing(true);
    setError(null);
    setPreview(null);
    setSaveFlash(null);

    const qs = new URLSearchParams();
    const baseQs = chfFieldToQuery(basePriceChf);
    if (baseQs.kind === "INVALID") return failFinally(baseQs.message, setPreviewing);
    if (baseQs.value !== undefined) qs.set("basePriceCents", baseQs.value);

    const discQs = chfFieldToQuery(discountPriceChf, { allowNull: true });
    if (discQs.kind === "INVALID") return failFinally(discQs.message, setPreviewing);
    if (discQs.value !== undefined) qs.set("discountPriceCents", discQs.value);

    const mrQs = pctFieldToQuery(marginRatePct);
    if (mrQs.kind === "INVALID") return failFinally(mrQs.message, setPreviewing);
    if (mrQs.value !== undefined) qs.set("marginRateBps", mrQs.value);

    try {
      const res = await fetch(
        `/api/admin/products/${props.productId}/pricing?${qs.toString()}`,
        { method: "GET" },
      );
      const body: unknown = await res.json();
      if (!res.ok) {
        setError(extractErrorMessage(body) ?? `Échec de l'aperçu (HTTP ${res.status})`);
        return;
      }
      const data = (body as { data: { preview: PreviewResult } }).data.preview;
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'aperçu");
    } finally {
      setPreviewing(false);
    }
  }

  async function runSave() {
    setSaving(true);
    setError(null);
    setSaveFlash(null);

    const body: Record<string, unknown> = {};

    const baseB = chfFieldToBody(basePriceChf);
    if (baseB.kind === "INVALID") return failFinally(baseB.message, setSaving);
    if (baseB.value !== undefined) body.basePriceCents = baseB.value;

    const discB = chfFieldToBody(discountPriceChf, { allowNull: true });
    if (discB.kind === "INVALID") return failFinally(discB.message, setSaving);
    if (discB.value !== undefined) body.discountPriceCents = discB.value;

    const mrB = pctFieldToBody(marginRatePct);
    if (mrB.kind === "INVALID") return failFinally(mrB.message, setSaving);
    if (mrB.value !== undefined) body.marginRateBps = mrB.value;

    if (reason.trim().length > 0) body.reason = reason.trim();

    try {
      const res = await fetch(`/api/admin/products/${props.productId}/pricing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const respBody: unknown = await res.json();
      if (!res.ok) {
        setError(extractErrorMessage(respBody) ?? `Échec de l'enregistrement (HTTP ${res.status})`);
        return;
      }
      const data = (respBody as { data: { priceChanged: boolean } }).data;
      setSaveFlash(
        data.priceChanged
          ? "Enregistré. Le prix a changé."
          : "Enregistré. Aucun changement de prix (valeurs identiques).",
      );
      setBasePriceChf("");
      setDiscountPriceChf("");
      setMarginRatePct("");
      setReason("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  function failFinally(msg: string, setBusy: (b: boolean) => void) {
    setError(msg);
    setBusy(false);
  }

  return (
    <div className="space-y-4 rounded-md border border-neutral-200 bg-white p-4">
      <div className="text-xs text-neutral-500">
        Les montants sont en <strong>CHF</strong> (p. ex. <code className="rounded bg-neutral-100 px-1">12.50</code>).
        Le taux de marge est en <strong>pourcentage</strong> (p. ex. <code className="rounded bg-neutral-100 px-1">15</code> ou <code className="rounded bg-neutral-100 px-1">12.5</code>).
        Laisser vide pour conserver la valeur actuelle.
        Taper <code className="rounded bg-neutral-100 px-1">null</code> pour effacer le prix soldé.
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input
          label={`Prix de base (${props.currency})`}
          placeholder={fmtChf(props.initialBasePriceCents)}
          value={basePriceChf}
          onChange={setBasePriceChf}
        />
        <Input
          label={`Prix soldé (${props.currency})`}
          placeholder={
            props.initialDiscountPriceCents !== null
              ? fmtChf(props.initialDiscountPriceCents)
              : "aucun"
          }
          value={discountPriceChf}
          onChange={setDiscountPriceChf}
        />
        <Input
          label="Taux de marge (%)"
          placeholder={fmtPct(props.initialMarginRateBps)}
          value={marginRatePct}
          onChange={setMarginRatePct}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={runPreview}
          disabled={previewing || saving}
          className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
        >
          {previewing ? "Aperçu en cours…" : "Aperçu"}
        </button>

        <div className="flex flex-1 items-center gap-2">
          <input
            type="text"
            placeholder="Motif du changement (facultatif)"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={saving}
            className="flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm focus:border-neutral-900 focus:outline-none disabled:opacity-50"
          />
          <button
            type="button"
            onClick={runSave}
            disabled={previewing || saving}
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {saving ? "Enregistrement…" : "Enregistrer et recalculer"}
          </button>
        </div>
      </div>

      {error !== null && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {saveFlash !== null && (
        <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {saveFlash}
        </div>
      )}

      {preview !== null && (
        <div className="space-y-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
          <div className="text-xs font-semibold uppercase text-neutral-500">
            Résultat de l&apos;aperçu
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            <Row label="Base" value={fmtMoney(preview.basePriceCents, preview.currency)} />
            <Row
              label="Soldé"
              value={
                preview.discountPriceCents !== null
                  ? fmtMoney(preview.discountPriceCents, preview.currency)
                  : "—"
              }
            />
            <Row
              label="Final"
              value={fmtMoney(preview.finalCents, preview.currency)}
              emphasis
            />
            <Row
              label="Marge"
              value={`${(preview.marginAppliedBps / 100).toFixed(2)}%`}
            />
            <Row
              label="Soldé appliqué"
              value={preview.wasDiscounted ? "oui" : "non"}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Field-to-query / field-to-body converters
// ---------------------------------------------------------------------------

type ConvertOk = { kind: "OK"; value: string | undefined };
type ConvertBodyOk = { kind: "OK"; value: number | null | undefined };
type ConvertErr = { kind: "INVALID"; message: string };

function chfFieldToQuery(
  raw: string,
  opts: { allowNull?: boolean } = {},
): ConvertOk | ConvertErr {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "OK", value: undefined };
  if (trimmed.toLowerCase() === "null") {
    if (!opts.allowNull) {
      return { kind: "INVALID", message: "Ce champ ne peut pas être null." };
    }
    return { kind: "OK", value: "null" };
  }
  const cents = parseChfToCents(trimmed);
  if (cents === null) {
    return { kind: "INVALID", message: `« ${raw} » n'est pas un montant valide.` };
  }
  return { kind: "OK", value: String(cents) };
}

function chfFieldToBody(
  raw: string,
  opts: { allowNull?: boolean } = {},
): ConvertBodyOk | ConvertErr {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "OK", value: undefined };
  if (trimmed.toLowerCase() === "null") {
    if (!opts.allowNull) {
      return { kind: "INVALID", message: "Ce champ ne peut pas être null." };
    }
    return { kind: "OK", value: null };
  }
  const cents = parseChfToCents(trimmed);
  if (cents === null) {
    return { kind: "INVALID", message: `« ${raw} » n'est pas un montant valide.` };
  }
  return { kind: "OK", value: cents };
}

function pctFieldToQuery(raw: string): ConvertOk | ConvertErr {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "OK", value: undefined };
  const bps = parsePctToBps(trimmed);
  if (bps === null) {
    return { kind: "INVALID", message: `« ${raw} » n'est pas un pourcentage valide.` };
  }
  return { kind: "OK", value: String(bps) };
}

function pctFieldToBody(raw: string): ConvertBodyOk | ConvertErr {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "OK", value: undefined };
  const bps = parsePctToBps(trimmed);
  if (bps === null) {
    return { kind: "INVALID", message: `« ${raw} » n'est pas un pourcentage valide.` };
  }
  return { kind: "OK", value: bps };
}

/**
 * "12.50" -> 1250. "12.5" -> 1250. "12" -> 1200. "12,50" -> 1250 (Suisse).
 * Négatif ou non numérique -> null.
 */
function parseChfToCents(raw: string): number | null {
  const normalized = raw.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/**
 * "15" -> 1500. "12.5" -> 1250. "0.5" -> 50. Max 100% = 10000 bps.
 */
function parsePctToBps(raw: string): number | null {
  const normalized = raw.replace(",", ".");
  if (!/^\d+(\.\d{1,4})?$/.test(normalized)) return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100);
}

// ---------------------------------------------------------------------------
// Petits helpers de présentation
// ---------------------------------------------------------------------------

function Input({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <div className="mb-1 text-xs text-neutral-600">{label}</div>
      <input
        type="text"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm focus:border-neutral-900 focus:outline-none"
      />
    </label>
  );
}

function Row({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-neutral-600">{label}</span>
      <span
        className={
          emphasis
            ? "font-semibold tabular-nums text-neutral-900"
            : "tabular-nums text-neutral-800"
        }
      >
        {value}
      </span>
    </div>
  );
}

function fmtMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("fr-CH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function fmtChf(cents: number): string {
  return (cents / 100).toFixed(2);
}

function fmtPct(bps: number): string {
  return (bps / 100).toFixed(2);
}

function extractErrorMessage(body: unknown): string | null {
  if (
    body !== null &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error: { message?: unknown } }).error === "object"
  ) {
    const msg = (body as { error: { message?: unknown } }).error.message;
    if (typeof msg === "string") return msg;
  }
  return null;
}
