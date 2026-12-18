import { diagnosticTransferOnly } from '../orders/services.js';
// Company information is private, versioned and reviewed before any new payment is offered.
import { automaticDiagnostic, enqueueIntake } from '../reports/automation.js';
import { HttpError } from '../http.js';
import { newId } from '../crypto.js';
import { SUPPORT_EMAIL } from '../support.js';
import { REPORT_SERVICES, REPORT_SERVICES_BY_ID, checkReportPrice, deliveryPeriod, reportDeliveryHours, cardPrice } from './services.js';
import { INTAKE_VERSION, intakeQuestionnaireFor, sectorLabel, validateIntakeAnswers } from './questionnaire.js';
import { reportCheckoutState } from './orders.js';
import { DIVERSIFICATION_ID as DV_ID, INTAKE_VERSION_DV_ES, dvEsPeriod, dvEsPrice, dvEsReviewEmail, dvEsSubmissionEmails, isSpanishForm } from './intake-es.js';
import { recordReview } from '../planner/diagnostic.js';

export const companyReport = service => REPORT_SERVICES.some(s => s.id === service);
export const intakeReady = ({config, mailer}) => Boolean(mailer?.configured && (config.reportAutomation?.enabled || config.operatorEmails?.length || config.adminToken));
const MAX_BYTES = 160000;
const editable = row => ['draft','needs_information'].includes(row.status);
const parse = x => x ? JSON.parse(x) : {};
const requestUrl = (config,id) => `${config.appUrl}#requests/${id}`;

async function find(db,id,accountId=null) {
  const row=await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(id).first();
  if(!row || accountId && row.account_id!==accountId) throw new HttpError(404,'request_not_found');
  return row;
}
export function requestView(row,{answers=false}={}) {
  return {id:row.id,service:row.service,service_name:REPORT_SERVICES_BY_ID.get(row.service)?.name,status:row.status,
    revision:row.revision,form_version:row.form_version,submitted_at:row.submitted_at,approved_at:row.approved_at,
    review_note:row.review_note,order_id:row.order_id,case_id:row.case_id??null,created_at:row.created_at,updated_at:row.updated_at,
    ...(answers?{answers:parse(editable(row)?row.draft_json:row.submitted_json),editable:editable(row)}:{})};
}
export async function listRequests(db,accountId=null) {
  const {results}=accountId
    ? await db.prepare('SELECT * FROM report_requests WHERE account_id = ? ORDER BY created_at DESC LIMIT 50').bind(accountId).all()
    : await db.prepare("SELECT r.*, a.email AS account_email FROM report_requests r JOIN accounts a ON a.id=r.account_id WHERE r.status != 'draft' ORDER BY CASE r.status WHEN 'submitted' THEN 0 WHEN 'needs_information' THEN 1 ELSE 2 END,r.updated_at DESC LIMIT 200").all();
  return results.map(r=>({...requestView(r),...(!accountId?{account_email:r.account_email}:{} )}));
}
export {find as findRequest};
export async function getRequest(db,id,accountId=null) {
  const row=await find(db,id,accountId);
  const {results:history}=await db.prepare('SELECT revision,form_version,submitted_at FROM report_request_revisions WHERE request_id = ? ORDER BY revision').bind(id).all();
  const result={...requestView(row,{answers:true}),history};
  if(!accountId) {
    result.account_email=(await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(row.account_id).first())?.email;
    result.outbox=(await db.prepare('SELECT id,kind,to_email,status,attempts,last_error,sent_at FROM notification_outbox WHERE order_id = ? ORDER BY created_at').bind(id).all()).results;
  }
  return result;
}
export async function startRequest({db,config,mailer,account,service,now,lang=null}) {
  if (diagnosticTransferOnly(config, service)) throw new HttpError(409, 'diagnostic_bank_transfer_only');
  if(!companyReport(service)) throw new HttpError(400,'unknown_service');
  if(!intakeReady({config,mailer})) throw new HttpError(503,'requests_unavailable');
  await db.prepare(`INSERT OR IGNORE INTO report_requests(id,account_id,service,status,form_version,created_at,updated_at) VALUES(?,?,?,'draft',?,?,?)`)
      .bind(newId('req'),account.accountId,service,lang==='es'&&service===DV_ID?INTAKE_VERSION_DV_ES:INTAKE_VERSION,now,now).run();
  let row=await db.prepare("SELECT * FROM report_requests WHERE account_id = ? AND service = ? AND status IN ('draft','submitted','needs_information','approved')").bind(account.accountId,service).first();
  // A Spanish visitor whose untouched draft was opened from the English form gets the Spanish form (nothing to migrate).
  if(lang==='es' && service===DV_ID && row.status==='draft' && (!row.draft_json || row.draft_json==='{}') && !row.revision && !isSpanishForm(row.form_version)) {
    await db.prepare("UPDATE report_requests SET form_version=?,updated_at=? WHERE id=? AND status='draft' AND draft_json='{}' AND revision=0").bind(INTAKE_VERSION_DV_ES,now,row.id).run();
    row=await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(row.id).first();
  }
  return requestView(row,{answers:true});
}
export async function saveRequest({db,accountId,id,answers,now}) {
  const row=await find(db,id,accountId);
  // A request made from a Deployment Planner case is edited in the case (one shared intake), never here.
  if(row.case_id) throw new HttpError(409,'managed_in_planner');
  if(!editable(row)) throw new HttpError(409,'request_locked');
  const result=validateIntakeAnswers(row.service,answers,{version:row.form_version});
  if(result.error) return {saved:false,problems:result.problems||[{field:'form',problem:result.error}]};
  const text=JSON.stringify(result.answers);
  if(text.length>MAX_BYTES) throw new HttpError(413,'answers_too_large');
  const changed=await db.prepare("UPDATE report_requests SET draft_json = ?,updated_at = ? WHERE id = ? AND status IN ('draft','needs_information')").bind(text,now,id).run();
  if(!changed.meta.changes) throw new HttpError(409,'request_locked');
  return {saved:true,draft_saved_at:now};
}
function mailStatement(db,now,{id,kind,to,subject,body},condition,params=[]) {
  return db.prepare(`INSERT OR IGNORE INTO notification_outbox(id,order_id,kind,to_email,subject,body,status,attempts,next_attempt_at,created_at)
    SELECT ?,?,?,?,?,?,'pending',0,?,? WHERE EXISTS(SELECT 1 FROM report_requests WHERE id = ? AND ${condition})`)
    .bind(newId('ntf'),id,kind,to,subject,body,now,now,id,...params);
}
// The statements of one submission (the request transition, its immutable revision and its two emails), built once
// for the request routes and for a Planner case. With `link` (a Planner case), every statement also requires the case
// write guard of the same transaction, and the transition records the case revision the answers were derived from.
export function submissionPlan({db,config,account,row,answers,now,link=null}) {
  if (diagnosticTransferOnly(config, row.service)) throw new HttpError(409, 'diagnostic_bank_transfer_only');
  const id=row.id;
  const spanish=isSpanishForm(row.form_version),version=spanish?row.form_version:INTAKE_VERSION;
  const checked=validateIntakeAnswers(row.service,answers,{final:true,version});
  if(checked.error) return {problems:checked.problems||[{field:'form',problem:checked.error}]};
  const text=JSON.stringify(checked.answers);
  if(text.length>MAX_BYTES) throw new HttpError(413,'answers_too_large');
  if(automaticDiagnostic(config,row.service)&&new TextEncoder().encode(text).length>50000)return {problems:[{field:'additional',problem:'shorten_automatic_brief_to_50000_bytes'}]};
  const rev=row.revision+1,service=REPORT_SERVICES_BY_ID.get(row.service),form=intakeQuestionnaireFor(row.service,version);
  const full=form.fields.flatMap(f=>f.extra?[f,f.extra]:[f]).filter(f=>checked.answers[f.id]!==undefined && f.kind!=='media_links' && !['visual_evidence_notes','evidence_links'].includes(f.id))
    .map(f=>`${f.label}:\n${Array.isArray(checked.answers[f.id])?checked.answers[f.id].join('\n\n'):checked.answers[f.id]===true?(spanish?'Sí':'Yes'):f.kind==='select'&&spanish?(f.options.find(o=>o[0]===checked.answers[f.id])?.[1]??checked.answers[f.id]):f.id==='sector'?sectorLabel(checked.answers[f.id]):checked.answers[f.id]}`).join('\n\n');
  const automatic=automaticDiagnostic(config,row.service);
  const messages=spanish ? dvEsSubmissionEmails({config,account,id,rev,full,support:SUPPORT_EMAIL}) : automatic ? [{id,kind:`request_customer_v${rev}`,to:account.email,subject:`Information received: ${service.name}`,body:`Your private form has been received for automated assessment. Any clarification and scope acceptance will be handled through your form before payment. Reports are generated and checked by AI. Nothing has been charged.\n\n${config.appUrl}#${row.case_id?`planner/${row.case_id}/diagnostic`:`requests/${id}`}`}] : [
    {id,kind:`request_operator_v${rev}`,to:SUPPORT_EMAIL,subject:`[Why Humanoid?] Information to review: ${service.name} (${id}, v${rev})`,body:`New company information for review BEFORE payment.\n\nCustomer email: ${account.email}\nRequest: ${id}\nRevision: ${rev}\nService: ${service.name}\n\n${full}\n\nReview the request, ask for missing information, or approve it to send the payment link.\nPrivate operator queue: ${config.appUrl}#ops/requests/${id}\nNo payment or delivery deadline has started.`},
    {id,kind:`request_customer_v${rev}`,to:account.email,subject:`Information received for review: ${service.name}`,body:`Your company information has been stored for our review. We will check that it is sufficient and ask for anything missing before sending a payment link. Submitting information does not charge you or start the report deadline.\n\nReview your information: ${requestUrl(config,id)}\nRequest: ${id}\nQuestions: ${SUPPORT_EMAIL}`},
  ];
  const g=link?` AND ${link.guard}`:'',ga=link?link.args:[];
  const statements=[
    db.prepare(`UPDATE report_requests SET status='submitted',draft_json=?,submitted_json=?,form_version=?,revision=?,submitted_at=?,review_note=NULL,approved_at=NULL,approved_revision=NULL,updated_at=?${link?',case_revision=?':''} WHERE id=? AND status IN ('draft','needs_information') AND revision=?${link?' AND case_id=?':''}${g}`)
      .bind(text,text,version,rev,now,now,...(link?[link.caseRevision]:[]),id,row.revision,...(link?[link.caseId]:[]),...ga),
    db.prepare(`INSERT OR IGNORE INTO report_request_revisions(request_id,revision,answers_json,form_version,submitted_at) SELECT id,revision,submitted_json,form_version,submitted_at FROM report_requests WHERE id=? AND revision=?${g}`).bind(id,rev,...ga),
    ...(automatic?[enqueueIntake(db,{requestId:id,revision:rev,now,guard:link?.guard,args:ga})]:[]),
    ...messages.map(m=>mailStatement(db,now,m,`status='submitted' AND revision=?${g}`,[rev,...ga])),
  ];
  return {rev,statements};
}
export async function submitRequest({db,config,account,id,answers,now,notify}) {
  const row=await find(db,id,account.accountId);
  if(row.case_id) throw new HttpError(409,'managed_in_planner');
  if(!editable(row)) {
    if(row.status==='rejected') throw new HttpError(409,'request_locked');
    return {submitted:true,already:true,request:requestView(row,{answers:true})};
  }
  const plan=submissionPlan({db,config,account,row,answers,now});
  if(plan.problems) return {submitted:false,problems:plan.problems};
  const result=await db.batch(plan.statements);
  await notify?.();
  return {submitted:true,already:!result[0].meta.changes,request:await getRequest(db,id,account.accountId)};
}
export async function reviewRequest({db,config,gateway,mailer,id,action,note,revision,sufficient,actor,now,notify}) {
  const row=await find(db,id);
  if(row.revision!==revision) throw new HttpError(409,'request_revision_changed');
  if(row.status==='approved' && action==='approve') return getRequest(db,id);
  if(row.status!=='submitted') throw new HttpError(409,'request_not_awaiting_review');
  if(!['approve','needs_information','reject'].includes(action)) throw new HttpError(400,'invalid_review_action');
  const reason=typeof note==='string'?note.trim():'';
  if(reason.length>2000) throw new HttpError(400,'review_note_too_long');
  if(action!=='approve' && !reason) throw new HttpError(400,'review_note_required');
  if(action==='approve') {
    if(sufficient!==true) throw new HttpError(400,'information_sufficiency_required');
    const sent=await db.prepare("SELECT status FROM notification_outbox WHERE order_id=? AND kind=?").bind(id,`request_operator_v${row.revision}`).first();
    if(sent?.status!=='sent') throw new HttpError(409,'request_email_not_sent');
    if(reportCheckoutState({config,gateway,mailer,service:row.service})!=='ready' || !config.reportPriceIds?.[row.service]) throw new HttpError(503,'report_payment_unavailable');
    // The payment link is only emailed when the configured Stripe price matches the published terms of the service
    // (for diversification, a one-time EUR 1,000 price), so the email never promises a price checkout cannot charge.
    let price; try { price=await gateway.retrievePrice(config.reportPriceIds[row.service]); } catch { throw new HttpError(503,'price_lookup_failed'); }
    if(checkReportPrice(price,{mode:gateway.mode,service:row.service}).length) throw new HttpError(503,'price_mismatch');
  }
  const customer=(await db.prepare('SELECT email FROM accounts WHERE id=?').bind(row.account_id).first()).email;
  const next=action==='approve'?'approved':action==='reject'?'rejected':'needs_information';
  const service=REPORT_SERVICES_BY_ID.get(row.service).name;
  const es=isSpanishForm(row.form_version)?dvEsReviewEmail({config,id,action,reason,price:dvEsPrice(cardPrice(row.service)),period:dvEsPeriod(reportDeliveryHours(row.service,cardPrice(row.service).currency)),support:SUPPORT_EMAIL}):null;
  const body=es ? es.body : action==='approve'
    ? `We have reviewed your information for the ${service} and confirmed that it is sufficient.\n\nYour payment link: ${requestUrl(config,id)}\nSign in with this email address to open the approved request and pay ${cardPrice(row.service).display}${cardPrice(row.service).tax?` ${cardPrice(row.service).tax}`:''}. No subscription is required. The report will be emailed within ${deliveryPeriod(reportDeliveryHours(row.service,cardPrice(row.service).currency))} of confirmed payment.\n\nRequest: ${id}\nQuestions: ${SUPPORT_EMAIL}`
    : `${action==='reject'?'We cannot proceed with this report at present.':'We need more information before we can offer payment.'}\n\n${reason}\n\n${action==='reject'?'Review your request':'Update and resubmit your information'}: ${requestUrl(config,id)}\nNothing has been charged. No report deadline has started.\nQuestions: ${SUPPORT_EMAIL}`;
  const changes=await db.batch([
    db.prepare("UPDATE report_requests SET status=?,draft_json=submitted_json,reviewed_at=?,reviewed_by=?,review_note=?,approved_at=?,approved_revision=?,updated_at=? WHERE id=? AND status='submitted' AND revision=?")
      .bind(next,now,actor,reason||null,action==='approve'?now:null,action==='approve'?row.revision:null,now,id,row.revision),
    mailStatement(db,now,{id,kind:`request_${action}_v${row.revision}`,to:customer,subject:es?es.subject:`${action==='approve'?'Payment link ready':action==='reject'?'Request review':'More information needed'}: ${service}`,body},'status=? AND revision=?',[next,row.revision]),
  ]);
  if(!changes[0].meta.changes) throw new HttpError(409,'request_review_changed');
  await recordReview(db,row,{action,note:reason,now});
  await notify?.();
  return getRequest(db,id);
}
