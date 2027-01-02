import {disclose} from '../company-studies/profile.mjs';
import {h,root,base,date,chapters,url,source,refs,go,jump,kicker,dl,paragraph,intro,section,note,fine,cards,tile,rows,callouts,attribution,photoInfo,graph,financial,fmt,num} from './kit.mjs';
function gallery(){
 const photos=['02','11','08','15'];
 return `<figure class="ir-gallery" aria-label="Photographs of the da Vinci Xi at Vesoul hospital">
 <div class="ir-frames">${photos.map((id,i)=>`<div class="ir-frame"${i?' hidden':''}><img src="${base}vesoul-${id}.jpg" alt="${h(photoInfo[id][0])}" ${i?'loading="lazy"':'fetchpriority="high"'}><span>${num(i+1)} / 04</span><p>${photoInfo[id][1]}<small>da Vinci Xi · Vesoul, France</small></p></div>`).join('')}
 <div class="ir-controls" hidden><button type="button" aria-label="Previous photograph">←</button><button type="button" aria-label="Next photograph">→</button></div></div>
 <figcaption>${jump('media','Photos and videos ↗')} · Vesoul · 2023 · <a href="${url('library')}#photographs">A.BourgeoisP · CC BY-SA 4.0</a></figcaption></figure>`;
}
function stat(label,value,key,caption){
 let series=financial.quarters.filter(q=>q[key]!=null).slice(-12);
 let v=series.map(x=>x[key]),hi=Math.max(...v),lo=Math.min(...v);
 let line=v.map((n,i)=>`${(i*96/(v.length-1)).toFixed(2)},${(32-(n-lo)/(hi-lo)*27).toFixed(1)}`).join(' ');
 return `<a class="ir-stat" href="${url('financials')}#series">${kicker(label)}<div><strong>${value}</strong><svg viewBox="0 0 100 38" aria-hidden="true"><polyline points="${line}"/><circle cx="96" cy="${line.split(',').pop()}" r="2.7"/></svg></div><small>${caption}</small></a>`;
}
import {hospitalStudy} from './field-evidence.mjs';
export function home(){
 const list=[
 ['buying','Should we start a programme?','Build the case for one procedure. Identify who has authority to release the room, the team and the first case.'],
 ['costs','What does each option really cost?','Set the same demand for purchase and lease. Test what happens when the start is slow or a minimum fee applies.'],
 ['hospitals','Where has it worked?',`Review ${hospitalStudy.st.assertions} observations in ${hospitalStudy.st.countries} markets. Follow two hospitals from board papers to first use, then stress their budget.`],
 ['outcomes','Does it help the patient?','Compare the operation, alternative and outcome. Shorter stays, fewer conversions and recurrence answer different questions.'],
 ['investment','Is the business worth the price?','Trace the money from a hospital procedure to the shareholder. Test the growth embedded in a valuation.'],
 ['method','What carries over to another robot?','Reuse the checks for an industrial arm or humanoid. Change the task, acceptance criteria, risk and evidence.']
 ];
 return `<div class="ir-hero"><div>${kicker('Robot research  /  01     ·     Surgical systems')}
 <h2>From the tender to the operating room</h2>
 <p class="ir-lead">What it takes to bring a da Vinci into an operating room, keep it in use and earn a return on the investment.</p>
 <div class="ir-actions">${go('buying','Follow a hospital decision','primary')}${go('investment','Analyse ISRG')}</div>
 <p class="ir-by">Independent research <span>·</span> ${date}</p></div>${gallery()}</div>
 <div class="ir-stats">${stat('da Vinci installed','12,094','dv','systems worldwide · +12% YoY')}${stat('da Vinci procedures','906,000','procedures','estimated in Q3 · +14% YoY')}${stat('Ion installed','1,152','ion','bronchoscopy systems')}${stat('Quarterly revenue','$3.05bn','sales','whole company · +22% YoY')}</div>
 ${fine(`Q3 2026 · Intuitive estimates at 30 September and for the quarter. Each trend covers up to 12 quarters. A hospital can have several systems. ${source('q326','Form 10-Q, pp. 36–43')}`)}
 <section id="find" class="ir-finder ir-no-print" aria-label="Search this collection">
 <div class="ir-tools"><label>Search the collection<input id="find-text" maxlength="200" type="search" placeholder="Hospital, operation, company filing, device code…" autocomplete="off"></label>
 <label>Evidence<select id="find-kind"><option value="">All sources</option></select></label><button type="button" class="ir-btn" id="find-clear">Clear</button></div>
 <div class="ir-examples"><span>Try</span>${['Valdecilla','Forth Valley','Lease','RIVAL','10-K 2025','470246'].map(x=>`<button type="button" data-term="${x}">${x}</button>`).join('')}</div>
 <div class="ir-find-state"><div class="ir-count" id="find-count" role="status"></div><a id="find-link" hidden>Link to this search ↗</a></div><div id="find-hits"></div><div class="ir-pages" id="find-pages" hidden></div>
 <noscript>Use the chapters above to browse. Interactive search requires JavaScript.</noscript></section>
 ${disclose('Hospital and investor decisions','Six starting points, a worked example and the evidence behind them')}
 ${section('questions','Start with the decision','',`<div class="ir-paths">${list.map(([id,n,t],i)=>`<a href="${url(id)}"><span>${num(i+1)}</span><div><h3>${n}</h3><p>${t}</p></div><i aria-hidden="true">↗</i></a>`).join('')}</div>`,'Research paths')}
 ${section('finding','Why use matters more than delivery',`In one quarter, Intuitive placed 546 da Vinci systems. Its installed base grew by 384. The gap matters to a buyer replacing an older unit and to an investor modelling growth.`,
 `<div class="ir-split">${graph('da Vinci systems in use at period end',financial.annual.filter(y=>y.dv!=null).map(y=>[y.year,y.dv]),'2005 to 2025 · units')}<div>${dl([
 ['Placement','A gross placement can be a replacement or a lease. Of those 546, Intuitive reported 150 trade-ins and 291 operating leases. The groups can overlap.'],
 ['Net change','12,094 at the end of September less 11,710 at the end of June. The 162-unit difference from gross placements is a residual. Trade-ins explain only part of the reconciliation.'],
 ['Use','Quarterly procedure volume rose 14% year on year, while reported use per system rose 2%. Look for the staff, room time and patients that put a new unit to work.']])}${refs(['q226','June filing'],['q326','September filing'],['annual25','Annual report'])}</div></div>`)}
 ${section('collection','Explore the evidence','',cards([
 tile('Worked examples','What would you approve?','Open a decision file for Forth Valley, Valdecilla or Melilla. Compare the record with twelve checks, add questions and print a board brief.',go('buying','Try a worked review','','#exercises')),
 tile('Markets','Start with a country','Follow the evidence to a site, study or procurement notice. See which Korean institutions expanded and what filled the second room in Isesaki.',go('markets','Choose a market')),
 tile('Forecasts','What would have to happen?','Test the final quarter against management’s outlook. Compare January ranges with results, then inspect the assumptions behind the share price.',go('investment','Run the test','','#outlook')),
 tile('Public purchasing','Find the contract','Search 1,370 TED notices, 168 distributor reports and 15,567 US federal awards. Follow a bid through to a contract or a decision to stop.',go('procurement','Search contracts')),
 tile('Hospital programmes','Follow the decision','Check the board papers, accepted quote, working rooms and outstanding evidence. Compare selected hospital histories.',go('hospitals','Explore hospitals','','#histories')),
 tile('Evidence','From a paper to a practice','Screen 6,142 PubMed references and see which clinical endpoints could change an investment in a service.',go('outcomes','Read the evidence')),
 tile('Company','From X to 5, SP and Ion','Compare platforms, software and dependencies. See where a new generation changes an existing programme.',go('systems','Compare systems')),
 tile('Regulation','201 premarket records','Check the US indication and look up recalls by event, model and product. Regional rules differ.',go('safety','Check the records')),
 tile('Shareholders','2,399 filings','Follow the income statement, cash flows and operating indicators back to SEC disclosures.',go('financials','Read the numbers')),
 tile('First person','In the room','Read about equipment handling, patient expectations, clinician confidence and what can go wrong.',go('voices','Read the accounts')),
 tile('Reporting','Outside the company','Compare reports with the original contract, clinical evidence or filing behind the headline.',go('press','Review the coverage')),
 tile('Index','592 website addresses','Search ten regional editions and Intuitive Ventures by product, market and subject. Eight addresses did not yield text.',go('library','Search the library'))
 ]))}
 </details>
 ${note('Scope of this edition',`This is a dated research collection. It does not enumerate every hospital or supersede local device instructions, clinical judgement, a hospital quotation or individual financial advice. ${jump('method','See the coverage and limits of each collection','#inventory')}.`)}
 <div class="ir-cross">${jump('library','Primary documents')}${jump('media','Hospital films','#videos')}<a href="#deployment-records">Catalogue records</a><a href="/other-robots/intuitive/">Robot catalogue</a><a href="/investment/">Investment</a><a href="/deployments/">Deployments</a></div>`;
}
