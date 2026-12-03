# Public palletising sample report

The report reads the fictional case and comparison inputs in `tools/planner-demo.mjs`, which also supplies the public Planner preview. The chapters supplement that case with example checks and operational detail.

Run `node tools/build-planner-demo-pdf.mjs` after installing the server dependencies. Set `CHROME` to a local Chrome or Chromium executable if the default installation is unavailable. The build uses the included Instrument Serif, Instrument Sans and JetBrains Mono fonts. Their SIL Open Font License notices are in `fonts/`.

Use `node tools/build-planner-demo-pdf.mjs --html` for render inspection. The `--check` option verifies page count and the source fingerprint recorded in the PDF, without launching a browser. Rebuild public pages after generating the PDF so the Planner links to its current version.
