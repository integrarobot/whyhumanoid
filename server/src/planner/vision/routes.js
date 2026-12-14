import { HttpError, privateJson, readJson } from '../../http.js';
import { findCase } from '../service.js';
import { requirePlanner } from '../export.js';
import { assistantSettings } from '../assistant/budget.js';
import { evidenceRecords, saveEvidence, removeSource } from './service.js';
import { capacityScenario, VISION_LIMITS } from './model.js';
import { analyzeEvidence } from './analyze.js';
import { PHYSICS_CATALOGUE } from '../physics/catalogue.js';
import { prepareComparison, evaluateComparison, saveComparison, comparisonPilot } from '../physics/service.js';

export function visionRoutes({db,config,provider,requireSession}) {
  const pattern = suffix => new RegExp(`^/v1/planner/cases/(case_[A-Za-z0-9_-]{6,64})/vision${suffix}$`);
  const access = async(request,now,m)=>{
    const account=await requireSession(request,now),row=await findCase(db,m[1],account.accountId);
    await requirePlanner(db,row,now,config);
    if(config.plannerVisionEnabled!==true) throw new HttpError(503,'vision_unavailable');
    return {account,row};
  };
  return [
    ['GET',pattern('/physics'),async(request,now,m)=>{await access(request,now,m);if(!config.plannerPhysicsEnabled)throw new HttpError(503,'physics_unavailable');return privateJson(200,PHYSICS_CATALOGUE);}],
    ...['prepare','evaluate','results','pilot','pilot-preview'].map(step=>['POST',pattern('/physics/'+step),async(request,now,m)=>{
      const {account,row}=await access(request,now,m);if(!config.plannerPhysicsEnabled)throw new HttpError(503,'physics_unavailable');
      const body=await readJson(request,['results','evaluate'].includes(step)?160000:32000);
      const out=step==='prepare'?await prepareComparison(db,row,body):step==='evaluate'?await evaluateComparison(db,row,body):step==='results'?await saveComparison(db,account,row,body,now):await comparisonPilot(db,account,row,body,now,config,step==='pilot-preview');
      return privateJson(step==='pilot'?201:200,out);
    }]),
    ['GET',pattern(''),async(request,now,m)=>{const {row}=await access(request,now,m);return privateJson(200,{case_id:row.id,revision:row.revision,records:await evidenceRecords(db,row.id),analysis_available:Boolean(assistantSettings(config).enabled && provider),local_recognition:{technology:'OpenCV.js',version:'4.13.0',method:'visual_pattern_matching'},limits:VISION_LIMITS});}],
    ['POST',pattern('/records'),async(request,now,m)=>{const {account,row}=await access(request,now,m);const out=await saveEvidence(db,account,row,await readJson(request,16000),now);return privateJson(200,out);}],
    ['POST',pattern('/remove-source'),async(request,now,m)=>{const {account,row}=await access(request,now,m);return privateJson(200,await removeSource(db,account,row,await readJson(request,2000),now));}],
    ['POST',pattern('/analyze'),async(request,now,m)=>{
      const {account,row}=await access(request,now,m),settings=assistantSettings(config);
      if(!settings.enabled||!provider)throw new HttpError(503,'vision_analysis_unavailable');
      const body=await readJson(request,VISION_LIMITS.requestBytes);
      if(!body||typeof body!=='object'||Array.isArray(body))throw new HttpError(400,'invalid_request');
      const media=(await evidenceRecords(db,row.id)).find(r=>r.id===body.media_ref&&r.kind==='media');
      if(!media)throw new HttpError(404,'evidence_not_found');
      const task=await db.prepare("SELECT data_json FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(media.data.task_ref,row.id).first();
      if(!task)throw new HttpError(422,'unknown_task');
      media.task=JSON.parse(task.data_json);
      return privateJson(200,await analyzeEvidence({db,provider,settings,account,row,media,body,now}));
    }],
    ['POST',pattern('/simulate'),async(request,now,m)=>{const {row}=await access(request,now,m);const body=await readJson(request,8000);if(!body||typeof body!=='object'||Array.isArray(body))throw new HttpError(400,'invalid_request');return privateJson(200,capacityScenario(await evidenceRecords(db,row.id),body));}],
  ];
}
