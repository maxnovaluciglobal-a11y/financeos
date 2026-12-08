import { describe, it, expect } from "vitest";
import {
  emailLayout, emailButton, emailCode, brandEmailBody, contrastRatio,
  EMAIL_BRAND, EMAIL_DARK, EMAIL_LOGO_URL, EMAIL_CONTRAST_PAIRS,
} from "./emailLayout.ts";
import { htmlToText } from "./emailText.ts";

const PURPLE = /#3C2282|#2D1D59|#8620D0|#7A21FF|#1E1044|#F4F1FB|#E6E0F5|#CBBFEA|#A897DA|#383645/i;

describe("emailLayout (BRD-5, grafito + lima desde el 08-dic-2026)", () => {
  const html = emailLayout({ lang: "en", bodyHtml: "<h2>Hi</h2><p>Body <a href=\"https://x\">link</a></p>", footerHtml: "Footer <a href=\"https://u\">unsubscribe</a>", preheader: "Pre <x>", tag: "Investments" });

  it("header: flat graphite (bgcolor + background-color), no gradient, no purple anywhere", () => {
    expect(html).toMatch(/<td class="mq-head[^"]*" bgcolor="#1C1D21" style="background-color:#1C1D21;padding:24px 28px">/);
    expect(html).not.toContain("linear-gradient");
    expect(html).not.toMatch(PURPLE);
    // Nada de las cabeceras anteriores.
    expect(html).not.toMatch(/#3C0097|#2F01B0|#4D12AC|#391E63/i);
  });

  it("white logo with alt text, lime rule under the header, light background", () => {
    expect(html).toContain(`src="${EMAIL_LOGO_URL}"`);
    expect(html).toContain('alt="moyiq"');
    expect(html).toMatch(/<img [^>]*style="[^"]*color:#FFFFFF/);
    expect(html).toContain(`background:${EMAIL_BRAND.accent}`);
    expect(html).toContain(`background:${EMAIL_BRAND.bg}`);
    expect(html).toMatch(/<html lang="en">/);
  });

  it("lime is text only in the header tag, on graphite", () => {
    expect(html).toMatch(/<td class="mq-tag"[^>]*color:#D0F06E">Investments</);
    expect(html.match(/(^|[^-])color:#D0F06E/gi)).toHaveLength(1);
    expect(emailLayout({ lang: "es", bodyHtml: "<p>x</p>" })).not.toMatch(/(^|[^-])color:#D0F06E/i);
  });

  it("footer: gray 50 with a top border, links in ink", () => {
    expect(html).toMatch(/class="mq-foot mq-footpad" style="padding:20px 28px;background:#FAFAFA;border-top:1px solid #E6E7EA;/);
    expect(html).toContain('<a href="https://u" style="color:#1C1D21;text-decoration:underline">');
  });

  it("600 px card that shrinks on phones; light and dark declared", () => {
    expect(html).toMatch(/class="mq-card" role="presentation" width="600"[^>]*style="width:600px;max-width:100%/);
    expect(html).toContain("@media (max-width:620px)");
    expect(html).toContain('meta name="color-scheme" content="light dark"');
    expect(html).toContain('meta name="supported-color-schemes" content="light dark"');
  });

  it("dark mode: darker graphite header, graphite palette, lime button", () => {
    const dark = html.match(/@media \(prefers-color-scheme:dark\)\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(dark).toContain(`.mq-card{background:${EMAIL_DARK.card}!important}`);
    expect(dark).toContain(`.mq-head{background:#111214!important;background-color:#111214!important}`);
    // Títulos, enlaces y texto comparten la tinta: en oscuro pasan a gris 50, también en el pie.
    expect(dark).toContain(`.mq-body [style*="color:#1C1D21"],.mq-foot [style*="color:#1C1D21"]{color:#FAFAFA!important}`);
    // El botón no hereda el gris 50 del selector genérico (a.mq-btn gana por especificidad).
    expect(dark).toMatch(/\.mq-body td\.mq-btn,\.mq-body a\.mq-btn\{background:#D0F06E!important;background-color:#D0F06E!important;color:#1C1D21!important\}/);
    expect(dark).not.toMatch(PURPLE);
    // El oscuro va en su propio <style>: Gmail descarta el bloque entero si no
    // entiende un selector, y el responsivo tiene que sobrevivir.
    expect(html.match(/<style>/g)?.length).toBe(2);
    expect(html.split("<style>")[1]).not.toContain("prefers-color-scheme");
  });

  it("preheader: escaped, hidden, padded so the body does not leak into the inbox preview, and out of the plain text", () => {
    expect(html).toContain("Pre &lt;x&gt;");
    expect(html).toMatch(/<div style="display:none;[^"]*mso-hide:all[^"]*">Pre &lt;x&gt;(&#847;&zwnj;&nbsp;){40}<\/div>/);
    expect(htmlToText(html)).not.toContain("Pre <x>");
  });

  it("brands headings (ink) and plain links (ink, underlined)", () => {
    expect(html).toMatch(/<h2 style="[^"]*color:#1C1D21;font-weight:600/);
    expect(html).toMatch(/font-family:Inter,system-ui/);
    expect(html).toContain(`<a href="https://x" style="color:${EMAIL_BRAND.brand};text-decoration:underline">`);
  });

  it("code block: ink on gray 50 with a gray border", () => {
    expect(emailCode("ABC")).toContain("color:#1C1D21;background:#FAFAFA;border:1px solid #E6E7EA");
  });

  it("omits the footer row when there is none", () => {
    expect(emailLayout({ lang: "es", bodyHtml: "<p>x</p>" })).not.toContain(`class="mq-foot`);
  });
});

describe("emailButton: bulletproof, lime with ink text", () => {
  const b = emailButton("https://a.test/?open=x&amp;ref=y", "Go");

  it("is a table whose cell is painted (bgcolor) so the whole button shows without <a> padding", () => {
    expect(b).toMatch(/^<table role="presentation"[^>]*><tr><td class="mq-btn" align="center" bgcolor="#D0F06E" style="background-color:#D0F06E;border-radius:8px;mso-padding-alt:14px 24px">/);
    expect(b).toContain('href="https://a.test/?open=x&amp;ref=y"');
  });

  it("lime fill, ink text, 8 px radius, never a pill", () => {
    expect(b).toContain(`background-color:${EMAIL_BRAND.button}`);
    expect(b).toContain(`color:${EMAIL_BRAND.onButton}`);
    expect(b).toContain("border-radius:8px");
    expect(b).not.toMatch(/border-radius:(999|50|100)/);
  });

  it("plain text keeps the label and the URL", () => {
    expect(htmlToText(b)).toBe("Go (https://a.test/?open=x&ref=y)\n");
  });

  it("brandEmailBody keeps links that already have a color (buttons) and is idempotent", () => {
    expect(brandEmailBody(b)).toBe(b);
    const once = brandEmailBody('<p><a href="https://x">l</a></p>');
    expect(brandEmailBody(once)).toBe(once);
  });
});

describe("contrast of every text/background pair (WCAG 2.x)", () => {
  it("contrastRatio matches known values", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#1C1D21")).toBeCloseTo(16.84, 1);
    expect(contrastRatio("#D0F06E", "#1C1D21")).toBeCloseTo(13.13, 1);
  });

  for (const p of EMAIL_CONTRAST_PAIRS) {
    it(`${p.name}: ${p.fg} on ${p.bg} ≥ ${p.min}`, () => {
      expect(contrastRatio(p.fg, p.bg)).toBeGreaterThanOrEqual(p.min);
    });
  }

  it("lime as text on a light background would fail (the reason for the rule)", () => {
    expect(contrastRatio(EMAIL_BRAND.accent, EMAIL_BRAND.card)).toBeLessThan(3);
  });
});
