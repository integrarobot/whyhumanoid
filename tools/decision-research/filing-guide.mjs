import {data,table,rows,detail,fine,refs,go,section,note,callouts,fmt} from './kit.mjs';
export function ownership(){
 const d=data('disclosures'),byYear=d.ownership;
 const tableYear=([year,r])=>[year,r.forms||0,r.P||0,r.S||0,r.M||0,r.F||0,r.G||0,r.A||0,r.J||0,r.X||0,r.amended||0];
 const years=Object.entries(byYear).filter(([,r])=>r.forms).reverse();
 const current=byYear['2026'];
 const header=['Filed','Forms 4','P','S','M','F','G','A','J','X','Forms 4/A'];
 return section('ownership','What did the ownership forms report?','A director’s filing can combine exercise of an option, withholding and a sale. Start with the transaction codes and then read the footnotes, price ranges and plan disclosures.',
 callouts([[current.forms,'Forms 4 filed','Original forms in 2026 through 16 December'],[current.salesForms,'Forms with an S row',current.markedSale+' of these forms mark the 10b5-1 box'],[current.notice,'Form 144 notices','Proposed sales filed separately']])+
 table(header,years.slice(0,5).map(tableYear),'Non-derivative common stock rows by filing year · counts, not shares','numeric')+
 detail('Earlier years','Inspect earlier electronic ownership filings',table(header,years.slice(5).map(tableYear),'Original Form 4 rows in the selected archive · earliest coverage may be partial','numeric'))+
 fine('P is a purchase. S is a sale. M records exercise or conversion. F covers securities used to pay an exercise price or taxes. G is a gift. A is an award, grant or other acquisition from the company. J requires a footnote. Three historical rows retain the original X code in 2005 and are shown separately. Form 4/A amendments are counted outside the original totals. The other columns exclude derivative-table entries.')+
 note('What the numbers cannot tell us',`${current.S} sale rows appear in ${current.salesForms} original reports with sales in the 2026 extract. One transaction can span several price lines. Several transactions can share a form. The 10b5-1 indicator applies at the form level and expresses the filer’s stated plan basis. It cannot establish motive or legal compliance. No trade value, net exposure or change in conviction follows from these counts.`)+
 rows([
 ['144','A proposed sale','The proposal can overlap a later reported transaction. Keep proposed sales out of executed totals. Check the actual transaction form and footnotes.'],
 ['13G','A holding at a date','Identify the holder, ownership basis, filing date and relevant measurement date. A later amendment can supersede an earlier percentage. Successive snapshots describe holdings at different dates. Adding them would overstate the position.'],
 ['Proxy','The capital allocation question','Reconcile equity awards and repurchases with net changes in diluted shares, cash outflow, vesting, cancellations and ownership retained. A compensation expense is separate from the open-market price of buying shares back.']
 ])+refs(['secowner','SEC code guide'],['secform4','Form 4, instructions 8–10'],['secr144','Form 144'],['secr13','SEC beneficial ownership rules'],['def26','Intuitive proxy'],['q326','Quarterly statement'])+
 go('library','Search the original filings','','#sec'));
}
export function archiveGuide(){
 const d=data('disclosures'),f=data('filings');
 if(d.records.length!==f.length)throw Error('Disclosures not aligned');
 const count=term=>d.records.filter(r=>r[0]===term).length;
 return fine(`${fmt(count('Keyword screen'))} primary texts screened for topics, ${fmt(count('Structured fields'))} structured submissions, ${fmt(count('Beneficial ownership'))} beneficial ownership records and ${count('PDF retrieved')} PDFs retrieved. ${count('Paper index')+count('Index only')} entry available by index only. The current-report pass also catalogued ${d.records.reduce((s,r)=>s+r[2].length,0)} attachments across ${d.records.filter(r=>r[2].length).length} packages.`)+
 detail('Scope','What a subject hit means',fine('A text screen looks for 23 themes in issuer documents and selected 8-K exhibits. Matches may come from risk disclosures, older periods or background material. They help locate a passage. They do not establish that an event occurred. A document without a tag may still contain relevant evidence.')+
 fine('Exhibits include selected earnings releases, material agreements and corporate records. Other exhibits remain in the full package. Retrieved PDF is a file status. Only a subset underwent detailed analysis. The 2014 shareholder report entry is paper-only in the index. Use the corresponding electronic annual filing for financial data.')+
 fine('For ownership reports, original Form 4 transaction counts cover non-derivative entries where the title identifies common stock. The separate derivative count covers transaction rows. Amendments remain separate even if they correct a previous entry. Form-level indicators never identify which line was covered by a plan.'))+
 go('investment','Read the transaction analysis','','#ownership');
}
