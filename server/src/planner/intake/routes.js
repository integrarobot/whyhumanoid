import { HttpError, privateJson, readJson } from '../../http.js';
import { diagnosticView, startDiagnostic, submitDiagnostic } from '../diagnostic.js';
import { intakeAccess, mediaList, editDraft, beginMedia, appendMedia, finishMedia, readMedia,reportMedia } from './service.js';
export async function reportReadiness(db,config,account,caseId,now){
  await intakeAccess(db,config,account,caseId,'write',now);
  return diagnosticView(db,account,caseId,config,now);
}
export async function requestReport(db,{config,mailer,notify},account,caseId,body,now){
  const row=await intakeAccess(db,config,account,caseId,'request',now);
  if(body?.acknowledgement!==true)throw new HttpError(422,'acknowledgement_required');
  const view=await diagnosticView(db,account,caseId,config,now);
  if(view.request?.status==='submitted'&&view.request.case_revision===body.revision)return {submitted:true,already:true,request:view.request};
  if(body.revision!==row.revision)throw Object.assign(new HttpError(409,'revision_conflict'),{body:{revision:row.revision}});
  if(view.problems.length)return {submitted:false,problems:view.problems};
  await startDiagnostic(db,{config,mailer},account,caseId,now);
  return submitDiagnostic(db,{config,notify},account,caseId,body,now);
}
export function intakeRoutes({db,config,mailer,notify,requireAuth,requireOperator}){
  const path=suffix=>new RegExp(`^/v1/planner/cases/(case_[A-Za-z0-9_-]{6,64})/intake${suffix}$`);
  const run=fn=>async(request,now,m)=>fn(await requireAuth(request,now),m[1],await readJson(request,60000),now);
  const response=({media,bytes})=>new Response(bytes,{headers:{'content-type':media.mime,'content-disposition':`attachment; filename*=UTF-8''${encodeURIComponent(media.filename)}`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
  return [
    ['GET', /^\/v1\/ops\/planner\/requests\/(req_[A-Za-z0-9_-]{6,64})\/media\/(pm_[A-Za-z0-9_-]{6,64})$/,async(r,n,m)=>{await requireOperator(r,n);return response(await reportMedia(db,config,m[1],m[2]));}],
    ['POST',path('/draft'),run(async(a,id,b,n)=>privateJson(200,await editDraft(db,config,a,id,b,n)))],
    ['GET',path('/media'),async(r,n,m)=>{const a=await requireAuth(r,n);await intakeAccess(db,config,a,m[1],'media',n);return privateJson(200,{media:await mediaList(db,m[1])});}],
    ['POST',path('/media/begin'),run(async(a,id,b,n)=>privateJson(200,await beginMedia(db,config,a,id,b,n)))],
    ['POST',path('/media/chunk'),run(async(a,id,b,n)=>privateJson(200,await appendMedia(db,config,a,id,b,n)))],
    ['POST',path('/media/complete'),run(async(a,id,b,n)=>privateJson(200,await finishMedia(db,config,a,id,b,n)))],
    ['GET',path('/media/(pm_[A-Za-z0-9_-]{6,64})'),async(r,n,m)=>{const {media,bytes}=await readMedia(db,config,await requireAuth(r,n),m[1],m[2],n);return new Response(bytes,{headers:{'content-type':media.mime,'content-disposition':`attachment; filename*=UTF-8''${encodeURIComponent(media.filename)}`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});}],
    ['GET',path('/readiness'),async(r,n,m)=>privateJson(200,await reportReadiness(db,config,await requireAuth(r,n),m[1],n))],
    ['POST',path('/request-report'),run(async(a,id,b,n)=>{const result=await requestReport(db,{config,mailer,notify},a,id,b,n);return privateJson(result.submitted?200:422,result);})],
  ];
}
