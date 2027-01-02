import {data,table,rows,detail,fine,callouts,fmt,section,refs,go} from './kit.mjs';
const money=data('transfers');
export const sourceId=r=>'https://openpaymentsdata.cms.gov/api/1/datastore/query/'+r[15]+'/0?conditions%5B0%5D%5Bproperty%5D=record_id&conditions%5B0%5D%5Bvalue%5D='+r[3]+'&conditions%5B0%5D%5Boperator%5D=%3D&limit=1';
export const payments=data('institutional-transfers');
export const fields=['Year','Class','Reporter ID','Record ID','Date · MM/DD/YYYY','Teaching hospital ID','CMS Certification Number','Institution as reported','City','State or territory','Value USD','Nature','Payments included','Related product','Dispute at publication','Dataset','CMS original'];
const values=new Set(payments.map(r=>r[3]));
if(values.size!==payments.length||payments.some(r=>r[13].length!==1||!/^[0-9]{6}$/.test(r[6])||!/^\d+$/.test(r[3])||!Number.isSafeInteger(r[10])))throw Error('CMS record');
for(const [year,,,ng,nr,n,th,c,rt,r,l,cl,nl] of money.annual){
 const rows=payments.filter(x=>+x[0]===year),by=name=>rows.filter(x=>x[1]===name);
 const loans=rows.filter(x=>x[11].startsWith('Long term')),sum=a=>a.reduce((s,x)=>s+x[10],0);
 if(new Set(rows.map(x=>x[6])).size!==n||by('General').length!==th||sum(by('General'))!==c||by('Research').length!==rt||sum(by('Research'))!==r||loans.length!==(l||0)||sum(loans)!==(cl||0))throw Error('CMS year '+year);
}
export const asCsv=x=>[...x.slice(0,10),(x[10]/100).toFixed(2),x[11],x[12],x[13].join(' | '),x[14],x[15],sourceId(x)];
export function transferView(tool,link){
 const t=money.totals;
 return section('payments','Look up a teaching hospital','US Open Payments, 2019–2025. Look for an institution’s reported financial relationship with the manufacturer. The direction is from the company to the recipient. This register is separate from procurement and clinical activity.',
 callouts([[fmt(t[1]+t[3]),'Published records','Two reporting entities, seven programme years'],[t[0],'Certification numbers','A hospital or network may appear under several names'],[fmt(t[5]),'Loan records','Across '+t[7]+' certification numbers starting in 2021']])+
 fine(`The general register is filtered to Intuitive Surgical, Inc. Research is filtered to Intuitive Surgical Operations, Inc. Only rows formally attributed to teaching hospitals are retained. The source lists ${money.ids} teaching hospital IDs and ${t[0]} distinct CMS certification numbers across the years. Neither figure counts robot installations.`)+
 '<div id="ir-payment-values"></div>'+tool('transfers','Institution, city, CCN, record or product','Orlando, DAVINCI XI, Ion…',['Programme year','Category','Nature','State or territory','Related product','Disputed'])+
 detail('Scope','What can I establish from a transfer?',rows([
 ['Check the name','Match by certification number and period','Names can change. One number may include more than one building. Leading zeros in a certification number matter. Read identifiers as text in exports.'],
 ['Check the unit','One record can group several payments','The count on the page is a count of rows. The reported value may be non-cash. A product named by the reporter does not establish a model assignment, device count, operation or agreement to buy.'],
 ['Check the category','Loans have their own reporting history','The long-term category began in 2021 for loans lasting at least 91 days in aggregate. It can cover supplies. Never total these loans with hospital purchases as a cost of the same equipment.'],
 ['Check the purpose','Ask for a contract and conflict declarations','The register does not establish misconduct or explain a purchasing decision. One row is marked disputed at publication. Verify subsequent corrections at CMS. No individual practitioner ledger is included.']
 ])+refs(['cmsterms','Glossary'],['cmsdict','Definitions'],['cmsrep','CMS Open Payments']))+
 `<div class="ir-cross">${link('hospital-transfers.csv','All institutional transfers')}${go('investment','Compare annual totals','','#transfers')}</div>`,'07  /  Disclosures');
}
