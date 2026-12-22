# CE evidence on robot profiles

Every published robot has a Regulations section and a status link near the specifications. Use its catalogue ID and canonical path together. Only the exact types in the finding are in scope. A family case, assessment of a component, press report, dealer promise or image of a badge cannot establish conformity of a delivered machine or the safety of a shared task.

The optional Robot CE Evidence sheet has one row per reviewed catalogue ID. Preserve the headers in tools/export-regulations.mjs. Use ISO dates, plain text, the vocabulary in STATUS_NOTES and up to three labelled, public HTTPS sources. Use the catalogue maker and robot exactly. For incomplete research, record what is missing. For a declaration, check product code, legal entity, date, legislation and signature and document gaps. Review the intended use and the physical plate separately. Recheck after changes to the configuration, marketing claim or source. New catalogue models get a neutral fallback until reviewed.

After independent editorial review, compare the native readback with the approved rows. Export the readback as a private JSON object keyed by the sheet title with a matrix including headers. Run the following in the repository root.

    node tools/export-regulations.mjs /path/to/private-readback.json
    node tools/export-regulations.mjs --check
    node tools/build-pages.mjs
    node --test tools/test-regulations.mjs

Only the two reviewed projections in data/regulations belong on the public site. Never commit private workbooks, search logs or correspondence. The frameworks file uses a stable source anchor per topic and links the document separately from its discovery page. Keep binding law, voluntary standards, drafts, test methods and procurement conditions distinct. These checks do not modify paid data, access or deployment counts.
