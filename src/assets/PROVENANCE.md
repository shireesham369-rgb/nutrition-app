# Bundled asset provenance

All files were copied once, unchanged, from the npm packages below (downloaded with `npm pack` on 18 Dec 2026). None of these packages is a dependency of the app.

## Fonts (SIL Open Font License 1.1)

| Family | Package | Files | Licence |
|---|---|---|---|
| Figtree 400, 500, 600, 700 | `@fontsource/figtree@5.3.1` | `fonts/figtree/figtree-{latin,latin-ext}-{400,500,600,700}-normal.woff2` | `fonts/figtree/OFL.txt` |
| Newsreader (variable: weight 200–800, optical size 6–72) | `@fontsource-variable/newsreader@5.3.1` | `fonts/newsreader/newsreader-{latin,latin-ext}-opsz-normal.woff2` | `fonts/newsreader/OFL.txt` |

The weights are the ones the 13 Figma text styles use: Newsreader Regular (400); Figtree Regular, Medium, SemiBold and Bold. Newsreader is the variable build because Figma renders Newsreader with optical sizing that follows the font size (a 48 px title uses the display cut); the static `@fontsource/newsreader` file has a single text-size cut. See docs/design-system.md, "Font check".

SHA-256:

```
8f98dd642986f1fa39c45b89665a57372897c235b36028e0e4a136e43dc5f8ab  figtree/figtree-latin-400-normal.woff2
953a6a4294b1205a1b4d4b9e5529478e8c9e1c5a67a9aa24a551414cd85b6f51  figtree/figtree-latin-500-normal.woff2
367d713287918784702563518f59239989da815c80d3c7337686b9816635a08b  figtree/figtree-latin-600-normal.woff2
7ec4f08d09f91d349917dd6592f6aaae66d8fe1bbd58fa24707961e79236616e  figtree/figtree-latin-700-normal.woff2
3f58126100ed4da09c54adcfb8fa9f642be69101d1e18dc4c0a5489ee9b904c5  figtree/figtree-latin-ext-400-normal.woff2
65f0ca6dc939a76e0d63fd7b1fae1039d0a8963d2ce68a00ec20122a452e3b08  figtree/figtree-latin-ext-500-normal.woff2
066f04a662a3b3f740f2e711548003e12c2475375e58a59477aa440c8fd03a17  figtree/figtree-latin-ext-600-normal.woff2
b3252ef48dfbfc51b2e7eecb4de8414dec694c4c83a16ef7afd319796235ef72  figtree/figtree-latin-ext-700-normal.woff2
45683de03de37187604102316c0b42c0cb2d8dc9c4140a20ad471c3148cc1278  newsreader/newsreader-latin-ext-opsz-normal.woff2
6e4f2958c3a7c4a80acde4e5a679abe7e01bc1e30b92be3c7a8b696ef401d101  newsreader/newsreader-latin-opsz-normal.woff2
```

## Icons (ISC)

`icons/*.svg` are from `lucide-static@1.94.0` (`package/icons/`), licence in `icons/LICENSE-lucide.txt`. The 18 icons are the Figma icon components: chevron-left, chevron-right, chevron-down, user, plus, minus, x, check, search, calendar, info, bookmark, house, notebook, notebook-pen and chart-column (used by the nine approved screens), plus droplet and flask-conical (Figma icon components used only on the pilot frame). The `Icon` component inlines their paths; `Icon.test.tsx` checks the inlined paths equal these files. New icons needed by approved V1 features are proposed before they are added.
