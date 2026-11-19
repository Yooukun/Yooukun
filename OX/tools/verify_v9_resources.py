#!/usr/bin/env python3
"""Private in-memory resource check; reports counts only, never URLs or node credentials."""
import argparse, concurrent.futures, collections, json, re, subprocess, urllib.request
from pathlib import Path
from manage import REGIONS, region_regex, sections, ROOT

p=argparse.ArgumentParser()
p.add_argument('--profile',type=Path,required=True)
p.add_argument('--profiles-dir',type=Path,required=True)
p.add_argument('--node',required=True)
a=p.parse_args()
resources=[]
for line in sections(a.profile.read_text())['[server_remote]']:
    tag=re.search(r'(?:^|,)\s*tag=([^,]+)',line)
    assert tag,'Resource without a unique tag'
    resources.append((tag[1].strip(),line.split(',')[0].strip()))
assert len({t for t,u in resources})==len(resources)

def fetch(item):
    tag,source=item
    try:
        info=None
        if source.startswith('https://'):
            req=urllib.request.Request(source,headers={'User-Agent':'Quantumult X'})
            with urllib.request.urlopen(req,timeout=30) as r:
                data=r.read().decode('utf-8-sig')
                info=r.headers.get('subscription-userinfo')
        else:
            path=(a.profiles_dir/source).resolve()
            assert path.is_relative_to(a.profiles_dir.resolve())
            data=path.read_text()
        result={'tag':tag,'content':data}
        if info is not None:result['info']=info
        return result
    except Exception as exc:
        raise RuntimeError('Node resource fetch failed; tag='+tag+'; type='+type(exc).__name__) from None

with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:inputs=list(pool.map(fetch,resources))
js='''const fs=require('fs');const assert=require('assert');const vm=require('vm');const rename=require(process.argv[1]);
const code=fs.readFileSync(process.argv[1],'utf8');
const input=JSON.parse(fs.readFileSync(0,'utf8'));const output=input.map(r=>{
const callbacks=[];const result=vm.runInNewContext(code,{$resource:r,$done:value=>{callbacks.push(value);return value;}});
assert.equal(callbacks.length,1);assert.strictEqual(result,callbacks[0]);assert.deepStrictEqual(Object.keys(result),['content']);assert.equal(typeof result.content,'string');
assert.equal(rename({...r,content:result.content}).content,result.content);
const lines=s=>s.split(/\\r?\\n/).filter(l=>/^(anytls|shadowsocks|vmess|vless|trojan|http|socks5)\\s*=/i.test(l.trim()));
const strip=l=>l.split(',').filter(x=>!/^\\s*tag\\s*=/.test(x)).join(',');
const inputLines=lines(r.content);const valid=inputLines.filter(l=>!rename.isMetadata(l.match(/(?:^|,)\\s*tag=(.*)$/)[1].trim()));
const before=new Set(valid.map(strip));const after=new Set(lines(result.content).map(strip));
assert.deepStrictEqual(before,after);return {tag:r.tag,lines:lines(result.content),input_records:inputLines.length,status_rows:inputLines.length-valid.length,subscription_header_present:typeof r.info==='string'};});
process.stdout.write(JSON.stringify(output));'''
proc=subprocess.run([a.node,'-e',js,str(ROOT/'modules/scripts/OX-node-prefix.js')],input=json.dumps(inputs),text=True,capture_output=True)
assert proc.returncode==0,'Node naming verification failed (private details withheld)'
outputs=json.loads(proc.stdout)
all_names=[];report=[];global_regions=collections.Counter()
for item in outputs:
    names=[re.search(r'(?:^|,)\s*tag=(.*)$',l)[1].strip() for l in item['lines']]
    all_names+=names
    counts={region:sum(bool(re.search(region_regex(region),name)) for name in names) for region in REGIONS}
    global_regions.update(counts)
    report.append({'resource_tag':item['tag'],'subscription_header_present':item['subscription_header_present'],'input_records':item['input_records'],'status_rows':item['status_rows'],'nodes':len(names),'identifier_nodes':sum(bool(re.search(r' \[[0-9a-f]{8,16}\]$',n)) for n in names),'protocols':dict(collections.Counter(l.split('=',1)[0].strip() for l in item['lines'])),'region_counts':counts,'all_nodes_only':sum(not any(re.search(region_regex(region),n) for region in REGIONS) for n in names)})
assert len(all_names)==len(set(all_names)), 'Duplicate names across resources'
assert all(global_regions[r]>0 for r in REGIONS),'A predefined region has no candidates; review before delivery'
print(json.dumps({'resources':report,'unique_nodes':len(all_names),'region_totals':dict(global_regions),'connection_fields_unchanged':True,'repeat_update_idempotent':True,'device_engine_tested':False},ensure_ascii=False))
