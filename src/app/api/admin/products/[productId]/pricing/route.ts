import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/server/auth/guards";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { computePrice } from "@/server/pricing/resolver";
import { recomputeProductPriceWithin } from "@/server/pricing/service";
import { assertCurrency } from "@/lib/money/currency";
import {
  badRequest,
  handle,
  notFound,
  ok,
} from "@/app/api/admin/_lib/respond";

export const dynamic = "force-dynamic";

/**
 * GET  /api/admin/products/[productId]/pricing
 *     Pricing PREVIEW. Pure read. No DB writes. No audit row.
 *     Optional query params override the live product values for the
 *     preview only.
 *
 *     Query params (all optional, integer cents/bps; "null" allowed where
 *     noted to force the value to null):
 *       basePriceCents
 *       discountPriceCents   (allow "null" -> no discount)
 *       marginRateBps        (defaults to product's current rate)
 *
 * POST /api/admin/products/[productId]/pricing
 *     EDIT + RECOMPUTE. Atomic. Writes Product overrides (if any) then
 *     recomputes price + audit log in one transaction.
 *
 *     Body (all fields optional):
 *       basePriceCents       integer cents
 *       discountPriceCents   integer cents or null (null clears discount)
 *       marginRateBps        non-negative integer bps
 *       reason               string up to 500 chars
 *
 *     If all override fields are omitted, behaves as pure recompute against
 *     current DB values (backwards-compatible).
 *
 * Both endpoints: SUPER_ADMIN only.
 */
type RouteContext = { params: { productId: string } };

// ---------------------------------------------------------------------------
// GET — preview
// ---------------------------------------------------------------------------

export const GET = handle(async (req, ctx) => {
  await requireRole("SUPER_ADMIN");
  const { productId } = (ctx as RouteContext).params;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      basePriceCents: true,
      discountPriceCents: true,
      marginRateBps: true,
      store: {
        select: { currency: true },
      },
    },
  });

  if (!product) return notFound("Product not found");

  if (product.basePriceCents === null) {
    return badRequest(
      "base_price_missing",
      "Product has no basePriceCents; cannot preview pricing.",
    );
  }

  const url = new URL(req.url);
  const parsed = parsePreviewOverrides(url.searchParams);
  if (parsed.kind === "INVALID") {
    return badRequest("invalid_preview_params", parsed.reason);
  }

  const basePriceCents = parsed.basePriceCents ?? product.basePriceCents;
  const discountPriceCents =
    parsed.discountPriceCents === "EXPLICIT_NULL"
      ? null
      : (parsed.discountPriceCents ?? product.discountPriceCents);
  const marginRateBps = parsed.marginRateBps ?? product.marginRateBps;

  const currency = assertCurrency(product.store.currency);

  const pricing = computePrice({
    basePriceCents,
    discountPriceCents,
    marginRateBps,
    currency,
  });

  return ok({
    productId,
    preview: {
      basePriceCents,
      discountPriceCents,
      marginRateBps,
      finalCents: pricing.final.amountMinor,
      marginAppliedBps: pricing.marginAppliedBps,
      wasDiscounted: pricing.wasDiscounted,
      currency,
    },
  });
});

// ---------------------------------------------------------------------------
// POST — edit + recompute (atomic)
// ---------------------------------------------------------------------------

export const POST = handle(async (req, ctx) => {
  // CSRF defense-in-depth: reject cross-origin POSTs before auth lookup.
  assertSameOrigin(req);

  const actor = await requireRole("SUPER_ADMIN");
  const { productId } = (ctx as RouteContext).params;

  const parsed = await parsePostBody(req);
  if (parsed.kind === "INVALID") {
    return badRequest(parsed.code, parsed.message);
  }

  const result = await prisma.$transaction(async (tx) => {
    if (parsed.hasOverrides) {
      const data: {
        basePriceCents?: number;
        discountPriceCents?: number | null;
        marginRateBps?: number;
      } = {};
      if (parsed.basePriceCents !== undefined) {
        data.basePriceCents = parsed.basePriceCents;
      }
      if (parsed.discountPriceCents !== undefined) {
        data.discountPriceCents = parsed.discountPriceCents;
      }
      if (parsed.marginRateBps !== undefined) {
        data.marginRateBps = parsed.marginRateBps;
      }

      await tx.product.updateMany({
        where: { id: productId },
        data,
      });
      // If no row matched, recomputeProductPriceWithin below throws a clean
      // PRODUCT_NOT_FOUND that maps to 404 via respond.handle.
    }

    return recomputeProductPriceWithin(tx, {
      productId,
      actor: `admin:${actor.id}`,
      reason: parsed.reason,
    });
  });

  return ok({
    productId: result.productId,
    priceChanged: result.priceChanged,
    auditLogId: result.auditLogId,
    pricing: {
      basePriceCents: result.pricing.base.amountMinor,
      finalCents: result.pricing.final.amountMinor,
      marginAppliedBps: result.pricing.marginAppliedBps,
      wasDiscounted: result.pricing.wasDiscounted,
      currency: result.pricing.final.currency,
    },
  });
});

// ---------------------------------------------------------------------------
// Preview-params parser
// ---------------------------------------------------------------------------

type Nullish<T> = T | "EXPLICIT_NULL";

type ParseResult =
  | {
      kind: "OK";
      basePriceCents?: number;
      discountPriceCents?: Nullish<number>;
      marginRateBps?: number;
    }
  | {
      kind: "INVALID";
      reason: string;
    };

function parsePreviewOverrides(params: URLSearchParams): ParseResult {
  const out: ParseResult = { kind: "OK" };

  const baseRaw = params.get("basePriceCents");
  if (baseRaw !== null) {
    const v = parseNonNegativeInt(baseRaw);
    if (v === null) return invalid("basePriceCents", baseRaw);
    out.basePriceCents = v;
  }

  const discountRaw = params.get("discountPriceCents");
  if (discountRaw !== null) {
    if (discountRaw === "null") {
      out.discountPriceCents = "EXPLICIT_NULL";
    } else {
      const v = parseNonNegativeInt(discountRaw);
      if (v === null) return invalid("discountPriceCents", discountRaw);
      out.discountPriceCents = v;
    }
  }

  const marginRaw = params.get("marginRateBps");
  if (marginRaw !== null) {
    const v = parseNonNegativeInt(marginRaw);
    if (v === null) return invalid("marginRateBps", marginRaw);
    out.marginRateBps = v;
  }

  return out;
}

function parseNonNegativeInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

function invalid(field: string, value: string): ParseResult {
  return {
    kind: "INVALID",
    reason: `Query param '${field}' must be a non-negative integer (got: "${value}")`,
  };
}

// ---------------------------------------------------------------------------
// POST body parser
// ---------------------------------------------------------------------------

type ParsedBody =
  | {
      kind: "OK";
      hasOverrides: boolean;
      basePriceCents?: number;
      discountPriceCents?: number | null;
      marginRateBps?: number;
      reason?: string;
    }
  | { kind: "INVALID"; code: string; message: string };

async function parsePostBody(req: Request): Promise<ParsedBody> {
  const empty: ParsedBody = { kind: "OK", hasOverrides: false };

  if (req.headers.get("content-length") === "0" || req.body === null) {
    return empty;
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return { kind: "INVALID", code: "invalid_body", message: "Could not read request body" };
  }
  if (text.length === 0) return empty;

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: "INVALID", code: "invalid_json", message: "Request body must be valid JSON" };
  }
  if (raw === null || typeof raw !== "object") {
    return { kind: "INVALID", code: "invalid_json", message: "Body must be a JSON object" };
  }

  const obj = raw as Record<string, unknown>;
  const out: ParsedBody = { kind: "OK", hasOverrides: false };

  if ("basePriceCents" in obj) {
    const v = obj.basePriceCents;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) {
      return { kind: "INVALID", code: "invalid_base_price", message: "basePriceCents must be a non-negative integer" };
    }
    out.basePriceCents = v;
    out.hasOverrides = true;
  }

  if ("discountPriceCents" in obj) {
    const v = obj.discountPriceCents;
    if (v === null) {
      out.discountPriceCents = null;
    } else if (typeof v === "number" && Number.isInteger(v) && v >= 0) {
      out.discountPriceCents = v;
    } else {
      return { kind: "INVALID", code: "invalid_discount_price", message: "discountPriceCents must be a non-negative integer or null" };
    }
    out.hasOverrides = true;
  }

  if ("marginRateBps" in obj) {
    const v = obj.marginRateBps;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) {
      return { kind: "INVALID", code: "invalid_margin_rate", message: "marginRateBps must be a non-negative integer" };
    }
    out.marginRateBps = v;
    out.hasOverrides = true;
  }

  if ("reason" in obj && obj.reason !== undefined && obj.reason !== null) {
    const r = obj.reason;
    if (typeof r !== "string" || r.length === 0 || r.length > 500) {
      return { kind: "INVALID", code: "invalid_reason", message: "reason must be a string up to 500 chars" };
    }
    out.reason = r;
  }

  return out;
}
