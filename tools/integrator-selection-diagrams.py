#!/usr/bin/env python3
"""Draw two specific engineering diagrams with original brand logo and real fonts.
Uses installed fontTools; font outlines make the SVGs standalone and stable.
"""
import argparse, pathlib, html
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

p=argparse.ArgumentParser();p.add_argument('--font-dir',required=True);p.add_argument('--out',required=True);a=p.parse_args()
root=pathlib.Path(__file__).resolve().parents[1];out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True)
fontdir=pathlib.Path(a.font_dir)
fonts={k:TTFont(fontdir/name) for k,name in {'sans':'InstrumentSans-latin-400.ttf','serif':'InstrumentSerif-Regular.ttf','mono':'JetBrainsMono-Regular.ttf'}.items()}
amber='#F0A23B';bone='#EAE6DD';muted='#B9B4AA';line='#484744';parts=[]
def width(s,size,font='sans'):
 f=fonts[font];cm=f.getBestCmap();return sum(f['hmtx'][cm.get(ord(c),'space')][0] for c in s)*size/f['head'].unitsPerEm
def text(x,y,s,size=21,font='sans',fill=bone):
 f=fonts[font];cm=f.getBestCmap();gs=f.getGlyphSet();cursor=0;glyphs=[]
 for c in s:
  name=cm.get(ord(c),'space');pen=SVGPathPen(gs);gs[name].draw(pen)
  if pen.getCommands():glyphs.append(f'<path transform="translate({cursor} 0)" d="{pen.getCommands()}"/>')
  cursor+=f['hmtx'][name][0]
 parts.append(f'<g aria-label="{html.escape(s,quote=True)}" fill="{fill}" transform="translate({x} {y}) scale({size/f["head"].unitsPerEm} {-size/f["head"].unitsPerEm})">'+''.join(glyphs)+'</g>')
def wrap(x,y,s,maxw,size=21,font='sans',fill=bone,leading=29):
 lines=[];row=''
 for word in s.split():
  trial=(row+' '+word).strip()
  if row and width(trial,size,font)>maxw:lines.append(row);row=word
  else:row=trial
 if row:lines.append(row)
 for i,row in enumerate(lines):text(x,y+i*leading,row,size,font,fill)
 return y+len(lines)*leading
def rect(x,y,w,h,stroke=line,fill='#111316'):
 parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{fill}" stroke="{stroke}"/>')
def arrow(x1,y1,x2,y2):
 parts.append(f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{amber}" stroke-width="2" fill="none" marker-end="url(#arrow)"/>')
def start(title,subtitle):
 parts.clear();parts.append('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1040" viewBox="0 0 1600 1040" role="img"><title>'+html.escape(title)+'</title><desc>'+html.escape(subtitle)+'</desc><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10" fill="#F0A23B"/></marker></defs><rect width="1600" height="1040" fill="#0B0C0E"/>')
 logo=(root/'assets/whyhumanoid-logo.svg').read_text();logo=logo.replace('width="4096" height="4096"','x="64" y="38" width="62" height="62"').replace('id="title"','id="brand-title"').replace('id="desc"','id="brand-desc"').replace('aria-labelledby="title desc"','aria-labelledby="brand-title brand-desc"')
 parts.append(logo);text(145,79,'Why Humanoid?',31);text(1536-width('whyhumanoid.com',18,'mono'),77,'whyhumanoid.com',18,'mono',amber)
 text(64,163,title,60,'serif');text(64,211,subtitle,23,fill=muted)
def box(x,y,w,tag,title,body,status=None):
 rect(x,y,w,226,amber if status=='tested' else line);text(x+22,y+33,tag,16,'mono',amber)
 yy=wrap(x+22,y+77,title,w-44,32,'serif',leading=35)+12
 wrap(x+22,yy,body,w-44,21,leading=28)
def footer(title,body):
 rect(64,835,1472,138);text(88,874,title,18,'mono',amber);wrap(88,912,body,1418,22,leading=30)
 text(64,1010,'SUPERVISED MVP  /  0.1.0  /  14 DEC 2026',15,'mono',muted)
def save(name):
 parts.append('</svg>');(out/name).write_text('\n'.join(parts)+'\n')

start('Choose an integrator','Execution: dated evidence, buyer review and the existing Planner case.')
xs=[64,442,820,1198];w=338
top=[('01  MANUAL START','Open the selector','Integrators, beside the decision method, or an accessible Planner case.'),('02  BUYER CONTEXT','Describe the operation','Task, territory, load and environment. Unknowns stay unknown; platform is optional.'),('03  KNOWLEDGE','Read published evidence','Dated provider and project records, sources and recorded robot links. No ANIMA proposals.'),('04  FIXED RULES','Check recorded scope','Task, integration role, service territory and exact platform. No HQ or phase shortcuts.')]
for x,b in zip(xs,top):box(x,260,w,*b)
bottom=[('08  CONTINUITY','Reopen and recheck','Read native saved options in a new session. Changed evidence requires a fresh review.'),('07  NATIVE PLANNER','Save candidate options','Existing ownership, entitlement, revision and retry ledger. Reconcile an uncertain save.'),('06  HUMAN GATE','Review and confirm','Buyer checks originals, chooses or creates a case, then explicitly confirms saving.'),('05  PROPOSAL','Return zero to three','Alphabetical candidates or abstention, attribute evidence, exclusions and three questions.')]
for x,b in zip(xs,bottom):box(x,555,w,*b)
for i in range(3):arrow(xs[i]+w+4,373,xs[i+1]-7,373);arrow(xs[i+1]-4,668,xs[i]+w+7,668)
arrow(1367,493,1367,548)
footer('THE BUYER DECIDES','Original pages require a separate check. Offers, demos, pilots and deployments retain their phases. Local support, SLA and exact site suitability stay unverified. A dedicated cell or cobot may be the better route.')
save('execution.svg')

start('From prototype to accepted use','Development lifecycle: package, installation and validated use are separate states.')
xs=[64,565,1066];w=470
for x,b in zip(xs,[('G0  DEFINED','Selection and readiness','Deterministic supervised build. Existing product and case store reused; dependencies recorded.'),('G1  PROPOSED','Prior acceptance contract','Quality, critical failures and useful outcome defined. Owner agreement, real sample and cost ceiling pending.'),('G2  TESTED / FICTIONAL','Draft review package','Core and native API tests, browser continuity, mobile widths and separate frozen technical scenarios.')]):box(x,260,w,*b,status='tested' if b[0].startswith('G2') else None)
for x,b in zip(xs,[('G5  PROPOSED','Operate and change','Appoint maintainer and substitute. Review quality, omissions and full cost; stop or revert on critical failure.'),('G4  PENDING','Real parallel pilot','Compare buyer and tool on the same authorised cases. Measure full work; owner accepts a bounded mode.'),('G3  PENDING','Actual installation','Verify real identity, access, feature flag, destinations and continuity in the intended environment.')]):box(x,555,w,*b)
arrow(541,373,558,373);arrow(1042,373,1059,373);arrow(1301,493,1301,548);arrow(1059,668,1042,668);arrow(558,668,541,668)
footer('CURRENT BOUNDARY','Review package and fictional software evidence only. No real installation, operational acceptance, retired manual work or savings claim. No merge or production rollout is authorised by this draft delivery.')
save('lifecycle.svg')
print('Created execution.svg and lifecycle.svg using original logo and outlined Instrument / JetBrains fonts.')
