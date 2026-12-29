import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { asRecord, asString } from "@/lib/parse";
import { CACHE_TTL_DAYS, cacheConsulta } from "@/lib/supermarkets/search";
import { normalizeSearchQuery } from "@/lib/supermarkets/normalize";

export const maxDuration = 15;

function cacheCutoffIso() {
  return new Date(Date.now() - CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export async function POST(request: Request) {
  const guard = await requireApiUser("select-price");
  if (isGuardFail(guard)) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const record = asRecord(body);
  const itemId = asString(record?.itemId);
  const supermarket = asString(record?.supermarket).slice(0, 80);
  const productName = asString(record?.productName).slice(0, 160);
  const query = normalizeSearchQuery(asString(record?.query)).slice(0, 80);
  if (!itemId || !supermarket || !productName) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const { data: item, error: itemError } = await guard.supabase
    .from("lista_compra")
    .select("id")
    .eq("id", itemId)
    .eq("user_id", guard.userId)
    .maybeSingle();
  if (itemError || !item) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  if (supermarket === "manual") {
    const price = Number(record?.price);
    if (!Number.isFinite(price) || price < 0 || price > 9999) {
      return Response.json({ error: "invalid" }, { status: 400 });
    }
    const { error } = await guard.supabase
      .from("lista_compra")
      .update({
        supermercado_elegido: "manual",
        producto_elegido: productName,
        precio_estimado: Math.round(price * 100) / 100,
        imagen_producto: null,
      })
      .eq("id", itemId)
      .eq("user_id", guard.userId);
    if (error) return Response.json({ error: "save" }, { status: 500 });
    return Response.json({
      supermarket: "manual",
      productName,
      price: Math.round(price * 100) / 100,
      imageUrl: null,
    });
  }

  if (!query) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const { data: cached, error: cacheError } = await guard.supabase
    .from("cache_productos_super")
    .select("supermercado, nombre_producto, precio, imagen_url")
    .eq("consulta", cacheConsulta(query))
    .eq("supermercado", supermarket)
    .eq("nombre_producto", productName)
    .gte("updated_at", cacheCutoffIso())
    .limit(1)
    .maybeSingle();
  if (cacheError || !cached) {
    return Response.json({ error: "stale" }, { status: 409 });
  }

  const price = Number(cached.precio);
  if (!Number.isFinite(price) || price < 0) {
    return Response.json({ error: "stale" }, { status: 409 });
  }

  const imageUrl = typeof cached.imagen_url === "string" ? cached.imagen_url : null;
  const { error } = await guard.supabase
    .from("lista_compra")
    .update({
      supermercado_elegido: supermarket,
      producto_elegido: productName,
      precio_estimado: price,
      imagen_producto: imageUrl,
    })
    .eq("id", itemId)
    .eq("user_id", guard.userId);
  if (error) return Response.json({ error: "save" }, { status: 500 });

  return Response.json({
    supermarket,
    productName,
    price,
    imageUrl,
  });
}
