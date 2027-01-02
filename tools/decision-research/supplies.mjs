import {section,h,data,refs,note,fine,dl,table,source,go} from './kit.mjs';
import {browserBlock} from './evidence.mjs';

export function supplies(){
 const d=data('parts');
 const cc=new Set(d.catalog.map(a=>a[2])),di=new Set(d.udi.map(a=>a[1]));
 const match=Array.from(cc).filter(k=>di.has(k)).length;
 return section('parts','What is in the quote?','Compare the 2026 US Multiport and SP instrument catalogues. Check the edition and country, and keep a training item separate from its clinical counterpart.',
 fine(`${d.catalog.length} catalogue entries · ${cc.size} distinct printed item codes · ${match} also appear as a model string in the US device extract below. No automatic substitution or ordering.`)+
 browserBlock('parts','Search part numbers or products','470246, 430250, SP, needle driver…',['Catalogue','Category','Check','Counting unit'])+
 note('Hold these lines for written clarification',`The Multiport catalogue assigns 470246 to a short right atrial retractor on page 6 and to a Force Feedback large needle driver on page 7. The ${source('udiatr','US device entry')} for 470246 names the retractor, as do the ${source('md95938a','US safety record')} and the ${source('mdexp','Swiss notice, p. 5')}. The SP catalogue prints 150 uses for clip applier 430250 on page 5 and 25 on page 12. The ${source('udiclip','US identifier')} confirms the device name. Both usage figures stay out of cost estimates pending current documentation from the manufacturer.`)+
 refs(['mfdoc30','Multiport, US, January 2026'],['mfdoc31','SP, US, 2026'],['notice','Extended use notice'],['https://manuals.intuitivesurgical.com/market','Manuals by market'])+
 fine('These fields support invoice review. Uses, closures, firings, packs and procedures have different denominators. An empty field may reflect an unlisted or disputed figure. A training instrument must stay out of the clinical stock list. The local label, current instructions and hospital procedures govern handling and use.'))+
 section('unitcost','What makes an instrument expensive?','Ask for the price per pack, number of units and actual usable life under the local process. Even a modest difference in early discards can change the cost per case.',
 table(['Driver','What to request','Reason'],[
 ['Price and quantity','A dated, delivered price per box and the box count. Identify the tax basis.','Two offers can quote a different unit for the same item.'],
 ['Useful life','Observed uses before retirement, in the same unit as the invoice model.','Damaged or expired stock can be withdrawn before a published maximum.'],
 ['Throughput','Usable sets per shift and turnaround including inspection, transport and release.','Adequate annual stock may still leave a room waiting on peak days.'],
 ['Extras','Single-use tips, cables, drapes, cleaning, trays, loss and repairs.','The instrument alone is seldom a complete cost per attempt.']
 ])+
 note('Illustrative cost per use','At a fictional €1,400 per instrument, 14 realised uses cost €100 each. With only 10, the capital consumed per use rises to €140. Both amounts exclude cleaning and other items. These numbers illustrate a purchasing calculation and provide no clinical reuse limit.')+
 refs(['mfdoc9','Reprocessing overview'],['mfdoc10','Staff resources'],['mfdoc8','Training Passport'])+go('costs','Build a programme budget')+go('safety','Compare two field actions','','#returns'))+
 section('identifiers','Which product record matches?','The US device identification database distinguishes models, packaging and label versions. Treat an exact code match as a starting point for technical review.',
 browserBlock('udi','Search a device identifier, model or brand','EndoWrist, 00886874112397, Ion…',['Distribution','Single use field','Catalogue overlap'])+
 fine(`US openFDA UDI extract updated ${h(d.date)}. ${d.udi.length} primary identifiers for Intuitive Surgical, Inc. across ${di.size} model strings. This snapshot includes inactive and legacy entries. The distribution field is the labeler’s record. It does not establish local stock, reimbursement, current indications, device clearance or absence of field actions. Other entities and spelling variants may fall outside this query.`)+
 refs([d.source,'Repeat the query'],['udiabstract','UDI data scope'],['udiguide','AccessGUDID'],['udiapi','Field documentation'])+go('safety','Check regulatory records'));
}
