import { describe, expect, it, vi } from "vitest";
// El mismo serializador que usa Next al publicar: no escapa nada, por eso el escape es nuestro.
import { resolveSitemap } from "next/dist/build/webpack/loaders/metadata/resolve-route-data";

/**
 * CANDADO 75 (10 dic 2026): `sitemap.xml` salió inválido durante semanas porque las miniaturas de
 * Pexels llevan `&` en la dirección. Search Console decía «1 error, 0 páginas descubiertas»: Google
 * no podía leer NINGUNA de las direcciones del mapa general.
 */
const MINIATURA = "https://images.pexels.com/videos/1/a.jpeg?auto=compress&cs=tinysrgb&h=630";

vi.mock("@/lib/db", () => ({ getDb: async () => ({}) }));
vi.mock("@/lib/site", () => ({ getBaseUrl: async () => "https://losupe.com" }));
vi.mock("@/lib/queries", () => ({
  listForSitemap: async () => [
    {
      id: "a1",
      lang: "es",
      slug: "una-nota",
      title: 'Ventas & marcas <hoy> dicen "ya"',
      excerpt: "R&B, P&G y <más>",
      section_id: "artistas",
      published_at: "2026-12-01T10:00:00.000Z",
      updated_at: "2026-12-01T10:00:00.000Z",
      image_url: MINIATURA,
      video_url: "https://videos.pexels.com/v.mp4?a=1&b=2",
      video_poster: MINIATURA,
    },
  ],
}));

describe("candado 75: el mapa del sitio es XML válido", () => {
  it("con `&`, `<` y comillas en direcciones y textos, Google lo puede leer", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const xml = resolveSitemap(await sitemap());
    const doc = new DOMParser().parseFromString(xml, "application/xml");

    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
    const texto = (etiqueta: string) => doc.getElementsByTagName(etiqueta)[0]?.textContent;
    // Escapado UNA sola vez: al leerlo vuelve el texto original.
    expect(texto("video:thumbnail_loc")).toBe(MINIATURA);
    expect(texto("image:loc")).toBe(MINIATURA);
    expect(texto("video:title")).toBe('Ventas & marcas <hoy> dicen "ya"');
    expect(texto("video:description")).toBe("R&B, P&G y <más>");
  });
});
