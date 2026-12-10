# Revisión de Google — 10 de diciembre de 2026

> Medición programada tras el plan del 26 de noviembre (candados 71 a 74). Mismo método: Search
> Console con la cuenta de Richard (`sc-domain:losupe.com`), búsqueda en vivo en Google Noticias y
> peticiones reales al sitio. El informe de páginas de Google llega hasta el **6 de diciembre**: solo
> recoge diez días del plan nuevo.

## 1. La respuesta corta

**Las páginas indexadas siguieron cayendo, pero casi se frenaron: de 63 a 55.** Antes se perdían
ochenta o noventa en cada tramo; ahora, ocho. Todavía no se puede decir que dejó de caer.

**Y apareció un fallo nuestro que el informe anterior no vio: el mapa general del sitio estaba roto.**
Google no podía leer ninguna de sus direcciones. Se arregló hoy (candado 75). El 26 de noviembre se
escribió «nada técnico está roto»: era un error, solo se había mirado que las direcciones
respondieran, no que el archivo del mapa fuera válido.

## 2. Comparación

| Qué                                    | 22 oct | 10 nov | 26 nov | **10 dic** |
| -------------------------------------- | ------ | ------ | ------ | ---------- |
| **Páginas indexadas**                  | 236    | 153    | 63     | **55**     |
| Páginas sin indexar                    | 457    | 708    | 790    | **781**    |
| Rastreada, actualmente sin indexar     | —      | 214    | 313    | **334**    |
| Descubierta, sin indexar               | —      | 184    | 182    | **180**    |
| Página con redirección                 | —      | 142    | 145    | **137**    |
| Duplicada, Google eligió otra canónica | 129    | 136    | 116    | **73**     |
| Excluida por «noindex»                 | —      | 24     | 26     | **49**     |

La subida de «noindex» es la esperada: es el archivo de relleno saliendo del índice (candado 73).

**Búsqueda web**

| Ventana                | Clics  | Impresiones | Posición media |
| ---------------------- | ------ | ----------- | -------------- |
| 28 días al 21 sep      | 30     | —           | —              |
| 28 días al 10 nov      | 1      | 19          | 18,1           |
| 28 días al 24 nov      | 2      | 14          | 15,4           |
| **28 días al 8 dic**   | **3**  | **7**       | **11,9**       |
| 3 meses (al 24 nov)    | 43     | 1.720       | 21,1           |
| **3 meses (al 8 dic)** | **27** | **1.210**   | **14,9**       |

Con tan pocas impresiones, la posición media no significa nada todavía.

**Google Noticias:** 0 clics y 0 impresiones en 28 días. `site:losupe.com` en `news.google.com`
sigue devolviendo **solo la portada**. Acciones manuales: ninguna.

## 3. El mapa del sitio roto (arreglado hoy)

- Search Console marcaba `sitemap.xml` con **1 error, 0 páginas descubiertas** (leído el 1 dic).
- **Causa:** las miniaturas de video de Pexels llevan el signo `&` en la dirección y Next escribe el
  mapa sin escapar nada. Con una sola, el archivo entero deja de ser XML.
- **Desde cuándo:** los videos se declaran en el mapa desde el 10 de noviembre.
- **Cuánto explica:** no todo. La caída empezó en octubre, antes del fallo. Sí le quitó a Google la
  lista de lo que debía visitar durante las semanas en que estábamos cambiando el sitio, y por eso
  no podía ver con orden qué notas salieron del índice y cuáles son las buenas.
- **Publicado y comprobado en vivo** el 10 de diciembre: el mapa se lee entero, 701 direcciones.
- El mapa de noticias estaba bien (14 direcciones, leído el 4 dic).

## 4. Comprobado en vivo

- El mapa general no trae las listas de curiosidades marcadas. Quedan las tres que se salvaron a
  propósito y **una pareja que se escapó**: «6 hechos sorprendentes sobre el internet» (es y en).
- Una nota marcada responde 200 con `noindex, follow`.
- `/__health` responde 200. Avisa de fichas de productos vencidas y de una corrida fallida hoy por
  una palabra clave de imagen demasiado larga.

## 5. Lo que Google está rechazando ahora

Los diez ejemplos más recientes de «rastreada, sin indexar» (30 nov a 6 dic) ya **no son
curiosidades**: son la portada en inglés, la sección de tecnología en inglés, la página de un autor y
notas de actualidad (petróleo, cripto, economía). Una nota de fútbol americano salió en Economía.
Cuando Google no indexa ni la portada en inglés, el problema es la confianza en el sitio entero.

## 6. El siguiente paso (recomendación firme)

1. **No cambiar el plan de cuatro notas.** Lleva dos semanas y la caída se frenó. No subir el cupo.
2. **Dejar que Google lea el mapa arreglado.** En la próxima medición debe decir «Correcto» y mostrar
   páginas descubiertas.
3. **Conseguir enlaces de otros sitios.** Es lo único que le dice a Google que alguien confía en este
   diario, y no se resuelve con código.
4. **Cuidar la sección de cada nota**: una de deportes en Economía resta credibilidad.
5. **Volver a medir el 24 de diciembre.** La cifra sigue siendo una: indexadas, hoy 55. Si baja de 50,
   el siguiente paso es recortar el archivo en inglés, que es donde Google duda hasta de la portada.
