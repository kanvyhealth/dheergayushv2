# Vendored fonts

> **These files must reach `dist/`.** `nest build` compiles `src/` and copies nothing
> else, so `nest-cli.json` carries an `assets` entry pointing here. Without it a
> production build has no fonts, `PrescriptionPdfService` logs an error at boot, and
> every prescription renders in a fallback face — while `pnpm dev` looks perfect,
> because it runs from source. The entry cannot be commented: `nest-cli.json` is
> strict JSON and a `//` line stops the CLI from starting at all.

These four files are used by **one thing**: the prescription PDF
(`src/modules/clinical/prescription-pdf.service.ts`). Nothing else in the API renders
type.

## Why they are committed rather than fetched

`@react-pdf/renderer` registers a font from a file path or a URL. A URL would mean the
API reaches out to a third-party CDN in the middle of issuing a clinical document —
so a Google Fonts outage, or a locked-down egress policy, would stop a Vaidya
prescribing. Committing the bytes makes the render a pure local operation.

## Why these files and not `next/font` or `@fontsource`

- `next/font` downloads at *build* time into `.next` and is a Next-only mechanism. The
  API is NestJS.
- `@fontsource/inter` and `@fontsource/fraunces` ship **woff/woff2 only**, and
  `@react-pdf/renderer` reads TrueType.
- Google Fonts' own repository carries only the **variable** TTFs for both families.
  `fontkit` will load a variable font at its default instance, which means one weight
  — and a prescription needs a weight contrast to stay legible printed in black and
  white, which is the phase-7 human checkpoint.

So these are static instances from each family's upstream project:

| File | Source | Used for |
|---|---|---|
| `Fraunces72pt-Regular.ttf` | [undercasetype/Fraunces](https://github.com/undercasetype/Fraunces) `fonts/ttf` | display text |
| `Fraunces72pt-SemiBold.ttf` | same | the masthead and the Vaidya's name |
| `Inter-Regular.ttf` | [rsms/inter](https://github.com/rsms/inter) v4.1, `extras/ttf` | body text |
| `Inter-SemiBold.ttf` | same | labels, and the registration number |

The **72pt optical size** of Fraunces is deliberate: Fraunces was chosen in phase 2 for
its optical-size axis, and a prescription's masthead is display type. The 9pt cut is
drawn for small text and looks thin and wide at 24pt.

## Licences

Both families are SIL Open Font License 1.1. The full texts are beside them as
`OFL-Fraunces.txt` and `OFL-Inter.txt` — the OFL requires the notice to travel with the
files, which is why they are here rather than only in a licence page.

Neither font is renamed, so the OFL's Reserved Font Name clause is not engaged.
