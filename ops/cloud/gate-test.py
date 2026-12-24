# Runs the real gate step of .github/workflows/worker-rehearsal.yml with a stub in place of gh, and checks what the
# workflow must never lose. From the repository root, with PyYAML, git and jq. No GitHub call.
import os, subprocess as sp, yaml

workflow = yaml.safe_load(open('.github/workflows/worker-rehearsal.yml'))
jobs = workflow['jobs']
assert list(workflow[True]) == ['workflow_dispatch'], 'manual only'
assert workflow['permissions'] == {'contents': 'read', 'actions': 'read'}
assert workflow['concurrency'] == {'group': 'worker-release', 'cancel-in-progress': False}
assert 'environment' not in jobs['preflight'] and jobs['test']['needs'] == 'preflight' and jobs['production']['needs'] == 'test'

head = sp.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
stub = '''gh() {
  case "$2" in
    */commits/main) echo "$MAIN";;
    *) printf '{"workflow_runs":[{"head_sha":"%s","conclusion":"%s"}]}' "$PUSH" "$CI";;
  esac
}
'''
count = 0
for name in ['test', 'production']:
    job = jobs[name]
    assert job['environment'] == 'worker-' + name
    steps = job['steps']
    # The token reaches two steps, both switched off by default, with the durable intent stored between them.
    names = [s.get('name') for s in steps]
    at = names.index('Intent (closed)')
    assert names[at:at + 3] == ['Intent (closed)', 'Store the intent', 'Release (closed)']
    assert [s['name'] for s in steps if 'secrets.' in str(s)] == ['Intent (closed)', 'Release (closed)']
    assert all(s['if'] == "vars.WORKER_RELEASE_ENABLED == 'true'" for s in steps[at:at + 3])
    assert all('secrets.' not in str(v) for k, v in job.items() if k != 'steps')
    assert all('--ignore-scripts' in line for s in steps for line in s.get('run', '').splitlines() if 'npm ' in line)
    gate = next(s['run'] for s in steps if s.get('name') == 'Require approved head and green push CI')
    for key in ['ok', 'APPROVED', 'MAIN', 'PUSH', 'GITHUB_SHA', 'CI', 'EXPECT']:
        env = dict(EXPECT=head, APPROVED=head, MAIN=head, PUSH=head, GITHUB_SHA=head, CI='success', GITHUB_REPOSITORY='fixture', PATH=os.environ['PATH'], HOME=os.environ.get('HOME', '/'))
        env[key] = 'failure'
        code = sp.run(['bash', '-c', stub + gate], env=env).returncode
        assert (code == 0) == (key == 'ok'), (name, key)
        count += 1
print(f'{count} gate checks passed')
