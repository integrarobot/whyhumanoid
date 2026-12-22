export const digitStyles = `<style>
.df{--edge:1px solid var(--line-2);font:16px/1.5 var(--f-sans);overflow-wrap:anywhere}
.df .df-meta,.df small{display:block;color:var(--bone-2);font:13px/1.5 var(--f-mono)}
.df .df-meta{color:var(--amber);text-transform:uppercase;letter-spacing:.07em}
.df h2,.df h3{margin:12px 0;font:normal clamp(27px,4vw,40px)/1.1 var(--f-serif);text-transform:none;letter-spacing:0;color:var(--bone)}
.df h3{font-size:27px;margin-top:30px}
.df .df-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line-2);border:var(--edge);margin:18px 0}
.df .df-grid div{background:var(--ink-1);padding:16px;font-size:14px}
.df .df-grid b{display:block;font:44px/1.15 var(--f-serif);color:var(--amber)}
.df details{border-top:var(--edge);padding:0;margin:0}
.df summary{display:grid;grid-template-columns:1fr 1fr 20px;align-items:center;gap:14px;cursor:pointer;padding:16px 4px;list-style:none}
.df summary::-webkit-details-marker{display:none}
.df summary:after{content:'+';color:var(--amber);font-size:22px}
.df details[open] summary:after{content:'−'}
.df summary:hover b,.df summary:focus-visible b,.df .df-status{color:var(--amber-hi)}
.df .df-inner{padding:18px;background:var(--ink-1);border-left:2px solid var(--amber);margin-bottom:16px}
.df strong{color:var(--neon)}
.df .df-links{display:flex;gap:12px 22px;flex-wrap:wrap;font-size:14px}
.df .df-gen{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:18px}
.df .df-gen div{border-top:var(--edge);padding-top:12px}
.df .df-gen b{display:block;color:var(--amber);margin-bottom:6px}
@media(max-width:680px){.df .df-grid{grid-template-columns:1fr 1fr}.df .df-gen{grid-template-columns:1fr}.df summary{grid-template-columns:1fr 20px;gap:6px}.df summary span{grid-column:1}.df summary:after{grid-column:2;grid-row:1/3}}
</style>`;
