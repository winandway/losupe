import type { MetadataRoute } from "next";

/**
 * Next escribe `sitemap.xml` pegando los textos tal cual, sin escapar. Una sola dirección con `&`
 * (las miniaturas de Pexels) invalida el archivo entero y Google no lee nada (candado 75).
 */
export function escaparMapa(entradas: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
  return escapar(entradas) as MetadataRoute.Sitemap;
}

function escapar(valor: unknown): unknown {
  if (typeof valor === "string") {
    return valor
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  if (Array.isArray(valor)) return valor.map(escapar);
  if (valor === null || typeof valor !== "object" || valor instanceof Date) return valor;
  return Object.fromEntries(Object.entries(valor).map(([clave, v]) => [clave, escapar(v)]));
}
