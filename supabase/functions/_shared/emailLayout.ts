// supabase/functions/_shared/emailLayout.ts
//
// Sistema visual único de los correos de la app (auditoría 360, BRD-5),
// actualizado al libro de marca de moyiq (17-nov-2026). Desde el 08-dic-2026
// usa la paleta grafito + lima, la misma que los newsletters (lib/brand.js del
// proxy, PALETTES.grafito): cabecera grafito con el logo blanco, línea lima,
// tarjeta blanca sobre fondo gris muy claro y pie gris 50 con borde superior.
// Reemplaza a la banda Impulso (26-nov a 08-dic-2026): ya no hay morado.
//
// Reglas de marca que respeta:
//   - Cabecera: grafito #1C1D21 plano (bgcolor y background-color, sin
//     degradado: Outlook de Windows la ve igual). Encima, el logo PNG blanco con
//     transparencia (v3) y la etiqueta de sección en lima (13,13:1 sobre
//     grafito). La lima solo es texto sobre grafito, nunca sobre fondo claro.
//   - Lima como acento: la línea de 3 px bajo la cabecera y el botón (lima con
//     texto en tinta, 13,13:1).
//   - Títulos y enlaces en tinta #1C1D21 (los enlaces, subrayados); secundario
//     y antetítulos en gris 600 #6B6F78.
//   - Verde y rojo solo para estado de dato, nunca como acento.
//   - Radios de 8 px, nunca píldora. Sin sombras.
//   - Modo oscuro: los clientes que respetan prefers-color-scheme (Apple Mail,
//     Outlook de Mac/iOS, Thunderbird) reciben la paleta grafito de la app (D6)
//     con la cabecera un tono más oscura (#111214) y el mismo botón lima; el
//     resto aplica su propia inversión, y como el logo es blanco sobre
//     transparente sigue legible sobre cualquier fondo oscuro. Los pares de
//     color están en EMAIL_CONTRAST_PAIRS y emailLayout.test.ts exige el mínimo
//     WCAG de cada uno.
//   - Inter si el cliente la tiene; si no, la fuente del sistema (system-ui).
//     Gmail no carga fuentes propias.
//
// Uso: emailLayout({ lang, bodyHtml, footerHtml, preheader }) envuelve el
// contenido; emailButton(href, label) es la única llamada a la acción (una por
// correo); brandEmailBody() impone colores y tipografía a títulos y enlaces.

// `brand` es el rol "títulos, enlaces y datos destacados" (hoy tinta);
// `tint`/`tintDeep` son el fondo y el borde de pie y bloques de código.
export const EMAIL_BRAND = {
  head: "#1C1D21",
  tag: "#D0F06E",
  brand: "#1C1D21",
  eyebrow: "#6B6F78",
  accent: "#D0F06E",
  button: "#D0F06E",
  onButton: "#1C1D21",
  bg: "#FAFAFA",
  card: "#FFFFFF",
  tint: "#FAFAFA",
  tintDeep: "#E6E7EA",
  ink: "#1C1D21",
  muted: "#6B6F78",
  pos: "#0E7A50",
  neg: "#C2272D",
} as const;

// Paleta del modo oscuro (tokens.css, [data-theme="dark"], D6): grafito de
// fondo, superficie 800, texto gris 50; cabecera más oscura y botón lima.
export const EMAIL_DARK = {
  head: "#111214",
  bg: "#1C1D21",
  card: "#2A2C31",
  foot: "#1C1D21",
  ink: "#FAFAFA",
  muted: "#A3A7AE",
  brandText: "#FAFAFA",
  button: "#D0F06E",
  onButton: "#1C1D21",
  tint: "#34363C",
  pos: "#47C292",
  neg: "#F09598",
} as const;

// Contraste WCAG 2.x entre dos colores hex (#RRGGBB).
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = hex.replace("#", "");
    const ch = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Todos los pares texto/fondo que usan los correos. min: 4,5 para texto normal
// y 3 para texto grande (≥ 24 px, o ≥ 18,66 px en negrita) o elementos no
// textuales. Los prueba emailLayout.test.ts.
const B0 = EMAIL_BRAND;
const D0 = EMAIL_DARK;
export const EMAIL_CONTRAST_PAIRS: { name: string; fg: string; bg: string; min: number }[] = [
  { name: "blanco (logo) sobre la cabecera grafito", fg: "#FFFFFF", bg: B0.head, min: 4.5 },
  { name: "etiqueta lima sobre la cabecera grafito", fg: B0.tag, bg: B0.head, min: 4.5 },
  { name: "texto principal sobre tarjeta", fg: B0.ink, bg: B0.card, min: 4.5 },
  { name: "títulos y enlaces sobre tarjeta", fg: B0.brand, bg: B0.card, min: 4.5 },
  { name: "texto secundario y antetítulos sobre tarjeta", fg: B0.muted, bg: B0.card, min: 4.5 },
  { name: "texto del pie sobre gris 50", fg: B0.muted, bg: B0.tint, min: 4.5 },
  { name: "enlaces del pie sobre gris 50", fg: B0.brand, bg: B0.tint, min: 4.5 },
  { name: "clave/código sobre gris 50", fg: B0.brand, bg: B0.tint, min: 4.5 },
  { name: "botón: tinta sobre lima", fg: B0.onButton, bg: B0.button, min: 4.5 },
  { name: "dato positivo sobre tarjeta", fg: B0.pos, bg: B0.card, min: 4.5 },
  { name: "dato negativo sobre tarjeta", fg: B0.neg, bg: B0.card, min: 4.5 },
  { name: "[oscuro] blanco y lima sobre la cabecera", fg: B0.tag, bg: D0.head, min: 4.5 },
  { name: "[oscuro] texto principal sobre superficie", fg: D0.ink, bg: D0.card, min: 4.5 },
  { name: "[oscuro] títulos y enlaces sobre superficie", fg: D0.brandText, bg: D0.card, min: 4.5 },
  { name: "[oscuro] texto secundario sobre superficie", fg: D0.muted, bg: D0.card, min: 4.5 },
  { name: "[oscuro] texto del pie sobre grafito", fg: D0.muted, bg: D0.foot, min: 4.5 },
  { name: "[oscuro] enlaces del pie sobre grafito", fg: D0.brandText, bg: D0.foot, min: 4.5 },
  { name: "[oscuro] clave/código sobre tinte", fg: D0.brandText, bg: D0.tint, min: 4.5 },
  { name: "[oscuro] botón: grafito sobre lima", fg: D0.onButton, bg: D0.button, min: 4.5 },
  { name: "[oscuro] botón contra la superficie", fg: D0.button, bg: D0.card, min: 3 },
  { name: "[oscuro] dato positivo sobre superficie", fg: D0.pos, bg: D0.card, min: 4.5 },
  { name: "[oscuro] dato negativo sobre superficie", fg: D0.neg, bg: D0.card, min: 4.5 },
];

export const EMAIL_FONTS = {
  display: "Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  body: "Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  mono: "ui-monospace,Menlo,Consolas,'Liberation Mono',monospace",
} as const;

// Logo horizontal BLANCO sobre TRANSPARENTE (288x100, 3x), servido por la
// propia app desde public/email/moyiq-logo-v3.png (emailLogo.test.ts). Va sobre
// la cabecera grafito (antes, la banda Impulso: un PNG con fondo opaco dejaba
// un rectángulo dentro del degradado). Se muestra a 96x33 (el libro de marca pide al menos 80 px de
// ancho; el v2 se veía a 75 px). v2 (blanco sobre #3C2282 opaco) y el viejo
// moyiq-logo.png quedan intactos para los correos ya enviados. La app debe
// desplegarse antes que las funciones para que el archivo v3 exista.
export const EMAIL_LOGO_URL = "https://app.moyiq.app/app/email/moyiq-logo-v3.png";
export const EMAIL_LOGO_SIZE = { width: 96, height: 33 } as const;

// Línea legal de los pies transaccionales (facturación, reporte): quién está
// detrás del servicio y cómo contactarlo. Mismo texto que optin y cancelación;
// el nombre de la LLC es el de legalMeta.js (OPERATOR). HTML ya escapado.
export const EMAIL_LEGAL_LINE = `moyiq · MAXNOVA &amp; LUCI Global LLC · <a href="mailto:support@moyiq.app">support@moyiq.app</a>`;

export const EMAIL_LINK_STYLE =`color:${EMAIL_BRAND.brand};text-decoration:underline`;
export const EMAIL_MUTED_STYLE = `color:${EMAIL_BRAND.muted};font-size:13px`;
export const EMAIL_H_STYLE = `font-family:${EMAIL_FONTS.display};color:${EMAIL_BRAND.brand};font-weight:600;font-size:20px;line-height:1.25;margin:0 0 12px`;

// Botón "a prueba de clientes": tabla con la celda pintada (bgcolor +
// background-color) y el enlace con su propio relleno, así el área entera se ve
// aunque el cliente ignore el padding del <a> (Outlook de Windows usa
// mso-padding-alt de la celda). Lima con texto en tinta, igual en claro y en
// oscuro (clase mq-btn). Un solo botón por correo.
const BUTTON_LINK_STYLE = [
  "display:inline-block",
  "padding:14px 24px",
  `background-color:${EMAIL_BRAND.button}`,
  `color:${EMAIL_BRAND.onButton}`,
  `font-family:${EMAIL_FONTS.body}`,
  "font-size:16px",
  "line-height:20px",
  "font-weight:600",
  "text-decoration:none",
  "border-radius:8px",
  "mso-padding-alt:0",
].join(";");

export function emailButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0"><tr><td class="mq-btn" align="center" bgcolor="${EMAIL_BRAND.button}" style="background-color:${EMAIL_BRAND.button};border-radius:8px;mso-padding-alt:14px 24px"><a class="mq-btn" href="${href}" target="_blank" style="${BUTTON_LINK_STYLE}">${label}</a></td></tr></table>`;
}

export function emailHeading(text: string): string {
  return `<h1 style="${EMAIL_H_STYLE}">${text}</h1>`;
}

// Bloque destacado para un dato a copiar (clave de licencia, código).
export function emailCode(text: string): string {
  return `<p class="mq-code" style="font-family:${EMAIL_FONTS.mono};font-size:20px;font-weight:600;letter-spacing:1px;color:${EMAIL_BRAND.brand};background:${EMAIL_BRAND.tint};border:1px solid ${EMAIL_BRAND.tintDeep};border-radius:8px;padding:14px 16px;text-align:center;margin:16px 0">${text}</p>`;
}

const HEADING_STYLE: Record<string, string> = {
  h1: `font-family:${EMAIL_FONTS.display};color:${EMAIL_BRAND.brand};font-weight:600;font-size:22px;line-height:1.2;margin:0 0 12px`,
  h2: `font-family:${EMAIL_FONTS.display};color:${EMAIL_BRAND.brand};font-weight:600;font-size:19px;line-height:1.25;margin:0 0 12px`,
  h3: `font-family:${EMAIL_FONTS.display};color:${EMAIL_BRAND.brand};font-weight:600;font-size:16px;line-height:1.3;margin:20px 0 6px`,
};

// Impone la marca a títulos y enlaces del contenido. Idempotente: un enlace
// con color propio (un botón) no se toca; los títulos se reescriben siempre.
export function brandEmailBody(html: string): string {
  return String(html ?? "")
    .replace(/<(h[123])(\s[^>]*)?>/gi, (_all, name: string) => `<${name} style="${HEADING_STYLE[name.toLowerCase()]}">`)
    .replace(/<a\b([^>]*)>/gi, (tag: string, attrs: string) => {
      if (/style\s*=\s*["'][^"']*color\s*:/i.test(attrs)) return tag;
      const clean = attrs.replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/i, "");
      return `<a${clean} style="${EMAIL_LINK_STYLE}">`;
    });
}

export interface EmailLayoutOptions {
  lang: string;
  bodyHtml: string;
  // Pie: texto legal, motivo del correo y baja (HTML ya armado).
  footerHtml?: string;
  // Texto oculto que muestran los clientes de correo junto al asunto.
  preheader?: string;
  title?: string;
  // Etiqueta corta a la derecha del logo (p. ej. "Invest").
  tag?: string;
}

function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Relleno tras el preheader: evita que el cliente complete la vista previa con
// el texto del cuerpo (o con el alt del logo). Caracteres invisibles estándar.
const PREHEADER_PAD = "&#847;&zwnj;&nbsp;".repeat(40);

// CSS del <head>. Lo leen los clientes que soportan <style> y media queries;
// todo lo esencial va además en línea. El modo oscuro reescribe los colores
// claros conocidos por selector de atributo (style*="color:#6B6F78"…), así
// cubre también el contenido de cada plantilla sin tocarlas una por una.
const D = EMAIL_DARK;
const B = EMAIL_BRAND;
// Dos bloques a propósito: Gmail descarta un <style> entero si encuentra algo
// que no soporta (los selectores de atributo del oscuro), y el primero, con lo
// responsivo, tiene que sobrevivir.
const BASE_CSS = `
body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}
table{border-collapse:collapse}
img{border:0;outline:none;text-decoration:none}
@media (max-width:620px){
.mq-card{width:100%!important}
.mq-pad{padding:24px 20px!important}
.mq-headpad{padding:20px!important}
.mq-footpad{padding:18px 20px!important}
}
`.trim();
const DARK_CSS = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
.mq-bg{background:${D.bg}!important}
.mq-card{background:${D.card}!important}
.mq-body{color:${D.ink}!important}
.mq-foot{background:${D.foot}!important;color:${D.muted}!important}
.mq-body [style*="color:${B.ink}"],.mq-foot [style*="color:${B.ink}"]{color:${D.ink}!important}
.mq-body [style*="color:${B.muted}"],.mq-foot [style*="color:${B.muted}"]{color:${D.muted}!important}
.mq-body [style*="color:${B.pos}"]{color:${D.pos}!important}
.mq-body [style*="color:${B.neg}"]{color:${D.neg}!important}
.mq-body [style*="background:${B.tint}"],.mq-body [style*="background-color:${B.tint}"]{background:${D.tint}!important}
.mq-body [style*="${B.tintDeep}"]{border-color:${D.tint}!important}
.mq-body td.mq-btn,.mq-body a.mq-btn{background:${D.button}!important;background-color:${D.button}!important;color:${D.onButton}!important}
.mq-head{background:${D.head}!important;background-color:${D.head}!important}
.mq-head a{color:#FFFFFF!important}
}
`.trim();

export function emailLayout(opts: EmailLayoutOptions): string {
  const { lang, bodyHtml, footerHtml, preheader, title, tag } = opts;
  const pre = preheader
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${EMAIL_BRAND.bg}">${escapeText(preheader)}${PREHEADER_PAD}</div>`
    : "";
  const tagCell = tag
    ? `<td class="mq-tag" align="right" valign="middle" style="font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${EMAIL_BRAND.tag}">${escapeText(tag)}</td>`
    : "";
  const footer = footerHtml
    ? `<tr><td class="mq-foot mq-footpad" style="padding:20px 28px;background:${EMAIL_BRAND.tint};border-top:1px solid ${EMAIL_BRAND.tintDeep};font-family:${EMAIL_FONTS.body};font-size:12px;line-height:1.5;color:${EMAIL_BRAND.muted}">${brandEmailBody(footerHtml)}</td></tr>`
    : "";
  const { width: LW, height: LH } = EMAIL_LOGO_SIZE;
  return `<!doctype html>
<html lang="${escapeText(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no"><title>${escapeText(title ?? "moyiq")}</title><style>${BASE_CSS}</style><style>${DARK_CSS}</style></head>
<body class="mq-bg" style="margin:0;padding:0;background:${EMAIL_BRAND.bg}">
${pre}
<table class="mq-bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${EMAIL_BRAND.bg}" style="background:${EMAIL_BRAND.bg}">
<tr><td align="center" style="padding:24px 12px">
<table class="mq-card" role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="${EMAIL_BRAND.card}" style="width:600px;max-width:100%;background:${EMAIL_BRAND.card};border-radius:10px;overflow:hidden">
<tr><td class="mq-head mq-headpad" bgcolor="${EMAIL_BRAND.head}" style="background-color:${EMAIL_BRAND.head};padding:24px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td align="left" valign="middle"><a href="https://moyiq.app" style="text-decoration:none;color:#FFFFFF"><img src="${EMAIL_LOGO_URL}" width="${LW}" height="${LH}" alt="moyiq" style="display:block;border:0;outline:none;width:${LW}px;height:${LH}px;color:#FFFFFF;font-family:${EMAIL_FONTS.display};font-size:24px;font-weight:600;line-height:${LH}px"></a></td>
${tagCell}
</tr></table>
</td></tr>
<tr><td bgcolor="${EMAIL_BRAND.accent}" style="height:3px;line-height:3px;font-size:0;background:${EMAIL_BRAND.accent}">&nbsp;</td></tr>
<tr><td class="mq-body mq-pad" lang="${escapeText(lang)}" style="padding:32px 28px;font-family:${EMAIL_FONTS.body};font-size:16px;line-height:1.6;color:${EMAIL_BRAND.ink}">
${brandEmailBody(bodyHtml)}
</td></tr>
${footer}
</table>
</td></tr>
</table>
</body></html>`;
}
