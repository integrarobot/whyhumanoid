// Local fixture DDL only. A veto survives restoration of the old field values.
// All authority changes must go through this database. No automatic re-certification.
export async function install(db){
 const ddl=[
 'CREATE TABLE review_veto(case_id TEXT PRIMARY KEY)',
 `CREATE TRIGGER stop_member AFTER INSERT ON review_veto BEGIN
 UPDATE review_lab SET rev=rev+1,body=json_set(body,'$.frozen',
   json(COALESCE((SELECT json_group_array(json(CASE WHEN EXISTS(
     SELECT 1 FROM json_each(f.value,'$.members') m WHERE m.value=NEW.case_id
   ) THEN json_set(f.value,'$.status','invalidated') ELSE f.value END))
   FROM json_each(body,'$.frozen') f),'[]')))
 WHERE singleton=1; END`,
 ...['UPDATE','DELETE'].map(kind=>`CREATE TRIGGER case_${kind} AFTER ${kind} ON planner_cases
 ${kind==='UPDATE'?'WHEN OLD.id IS NOT NEW.id OR OLD.account_id IS NOT NEW.account_id OR OLD.revision IS NOT NEW.revision OR OLD.archived_at IS NOT NEW.archived_at':''}
 BEGIN INSERT OR IGNORE INTO review_veto SELECT OLD.id WHERE EXISTS(
 SELECT 1 FROM review_lab l,json_each(l.body,'$.rows') r WHERE r.key=OLD.id); END`),
 `CREATE TRIGGER review_authority AFTER UPDATE OF body ON review_lab
 WHEN json_extract(OLD.body,'$.rows') IS NOT json_extract(NEW.body,'$.rows')
 OR json_extract(OLD.body,'$.roles') IS NOT json_extract(NEW.body,'$.roles')
 BEGIN INSERT OR IGNORE INTO review_veto
 SELECT o.key FROM json_each(OLD.body,'$.rows') o
 LEFT JOIN json_each(NEW.body,'$.rows') n ON o.key=n.key
 WHERE n.key IS NULL OR
 ${['owner','org','segment','caseRevision','date','evidence','permitted'].map(k=>"json_extract(o.value,'$."+k+"') IS NOT json_extract(n.value,'$."+k+"')").join(' OR ')}
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.body,'$.roles') role WHERE role.key=json_extract(o.value,'$.owner') AND role.value='client')
 OR (json_extract(o.value,'$.final.kind')='verified' AND NOT EXISTS(
  SELECT 1 FROM json_each(NEW.body,'$.roles') reviewer
  WHERE reviewer.key=json_extract(o.value,'$.final.attestation.by')
  AND reviewer.value=json_extract(o.value,'$.final.attestation.role')))
 OR (json_extract(o.value,'$.final.kind')='verified' AND
 json_extract(o.value,'$.final.seq') IS json_extract(n.value,'$.final.seq')
 AND json_extract(o.value,'$.final') IS NOT json_extract(n.value,'$.final'));
 END`
 ]
 for(const sql of ddl)await db.prepare(sql).run()
}
// DB-side comparison of every frozen member to its verified version. No filtering.
export const memberGuard=`NOT EXISTS (
 SELECT 1 FROM json_each(?) m
 LEFT JOIN planner_cases p ON p.id=m.value
 LEFT JOIN accounts a ON a.id=p.account_id
 LEFT JOIN review_veto v ON v.case_id=m.value
 WHERE p.id IS NULL OR a.id IS NULL OR v.case_id IS NOT NULL
 OR p.archived_at IS NOT NULL
 OR p.account_id IS NOT json_extract(?, '$['||m.key||'].owner')
 OR p.revision IS NOT json_extract(?, '$['||m.key||'].caseRevision')
)`
