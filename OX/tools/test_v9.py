"""Migration preservation and future resource policy coverage; no private data fixtures."""
import json, re
from pathlib import Path
from manage import ROOT, SERVICES, REGIONS, SERVICE_ORDER, initial_selections, policy_lines, profile, sections, region_regex
from upgrade_v9 import transform

policy=policy_lines()
assert len(policy)==42
assert policy[0].startswith('static = 默认代理, proxy, img-url=')
assert policy[1].startswith('url-latency-benchmark = 自动优选, server-tag-regex=.+,')
expected_order=['默认代理','自动优选','全部节点','兜底策略']+SERVICE_ORDER+list(REGIONS)
assert [l.split('=',1)[1].split(',')[0].strip() for l in policy]==expected_order
options='默认代理, direct, 自动优选, '+', '.join(REGIONS)+', 全部节点'
for line in policy[3:29]:
    assert line.split(', ',1)[1].split(', img-url=')[0]==options
    assert 'server-tag-regex' not in line
assert not any('resource-tag-regex' in l for l in policy)
names={l.split('=',1)[1].split(',')[0].strip() for l in policy}
assert names.intersection(REGIONS)==set(REGIONS)
assert '故障切换' not in names
assert len(initial_selections())==27
assert initial_selections()['OpenAI']==initial_selections()['Claude']=='默认代理'
assert all(initial_selections()[p]=='direct' for n,p,d in SERVICES if d=='direct' and n!='Lan')

original='''# synthetic private profile
[general]
server_check_url = http://example.invalid/test
[dns]
server = [2402:4e00::]:53
alias = private.invalid:another.invalid
[policy]
static = 默认代理, 香港
static = 香港, resource-tag-regex=^old$
[server_remote]
https://example.invalid/one, tag=Kuromis, enabled=true, opt-parser=false
https://example.invalid/two, tag=kuromis_b, enabled=true, opt-parser=false
mono.snippet, tag=mono, enabled=true, opt-parser=false
[filter_remote]
https://example.invalid/rules, tag=test, force-policy=OpenAI
[rewrite_remote]
https://example.invalid/rewrite, enabled=false
[server_local]
[filter_local]
final, 兜底策略
[rewrite_local]
[task_local]
[http_backend]
[mitm]
p12 = synthetic-certificate
passphrase = synthetic-password
skip_validating_cert = false
'''
out=transform(original,wifi='SyntheticSSID')
assert transform(out,wifi='SyntheticSSID')==out
a,b=sections(original),sections(out)
assert a.keys()==b.keys()
for key in a:
    if key not in ('[general]','[policy]','[server_remote]','[task_local]'):assert a[key]==b[key],key
assert 'running_mode_trigger = filter, filter, SyntheticSSID:all_direct' in b['[general]']
assert all('opt-parser=true' in l for l in b['[server_remote]'])
assert all(any('tag='+tag+',' in l for l in b['[server_remote]']) for tag in ['Kuromis','kuromis_b','mono'])
assert 'ssid_suspended_list' not in out
assert not any(l.startswith(('event-network','*','0 ')) for l in b['[task_local]'])
assert len(b['[task_local]'])==1
assert b['[policy]']==policy
assert 'SyntheticSSID' not in profile() # SSID only in private migration output.
for node in ['Kuromis · JP 01','kuromis_b · JP 01','new-provider · Tokyo 01']:
    assert re.search(region_regex('日本'),node)
    assert re.search(r'.+',node)
assert re.search(region_regex('美国'),'mono · 🇺🇸 Fremont 1 [0123456789abcdef]')
assert re.search(region_regex('英国'),'mono · 🇬🇧 London 1 [0123456789abcdef]')
assert re.search(region_regex('印度'),'mono · 🇮🇳 Mumbai 1 [0123456789abcdef]')
for node in ['Japan-airport · Germany 01','unknown · Japan US 01','unknown · Canada 01']:
    assert not re.search(region_regex('日本'),node)
assert all(not re.search(region_regex(r),'unknown · Japan US 01') for r in REGIONS)
assert all(not re.search(region_regex(r),'airport · 200.18 GB | 200 GB') for r in REGIONS)
assert '全部节点' in policy[3] # Unknown country still has a shared selection entry.
assert original.replace('tag=kuromis_b','tag=Kuromis')!=original
try:transform(original.replace('tag=kuromis_b','tag=Kuromis'))
except AssertionError:pass
else:raise AssertionError('Duplicate resource tags accepted')
print('PASS v9: agreed 42-policy order, regional shared selection, all-node escape, cities/flags, conflicting/source names, no provider whitelist, preserved private sections, idempotent migration, one manual task.')
