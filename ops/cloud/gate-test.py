# Run from repo root with python3, PyYAML, git, jq. No GitHub calls.
import os,subprocess as sp,yaml
jobs=yaml.safe_load(open('.github/workflows/worker-rehearsal.yml'))['jobs']
assert jobs['production']['needs']=='test'
head=sp.check_output(['git','rev-parse','HEAD'],text=True).strip()
stub="""gh() {
 case "$2" in
 */commits/main) echo "$MAIN";;
 *) printf '{"workflow_runs":[{"head_sha":"%s","conclusion":"%s"}]}' "$PUSH" "$CI";;
 esac
}
"""
for name,job in jobs.items():
 assert job['environment']=='worker-'+name
 for key in ['ok','APPROVED','MAIN','PUSH','GITHUB_SHA','CI','EXPECT']:
  env=dict(EXPECT=head,APPROVED=head,MAIN=head,PUSH=head,GITHUB_SHA=head,CI='success',GITHUB_REPOSITORY='fixture',PATH=os.environ['PATH'])
  if 'GIT_DIR' in os.environ: env['GIT_DIR']=os.environ['GIT_DIR']
  env[key]='failure'
  code=sp.run(['bash','-c',stub+job['steps'][1]['run']],env=env).returncode
  assert (code==0)==(key=='ok'),(name,key)
print('14 gate checks passed')
