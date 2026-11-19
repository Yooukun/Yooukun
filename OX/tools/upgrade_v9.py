#!/usr/bin/env python3
"""Preserve a private profile, replacing only the approved v9 sections/settings."""
import argparse, os, re
from pathlib import Path
from manage import policy_lines

INIT='event-interaction OX-init-v9.js, tag=OX-v9首次初始化, enabled=true'

def transform(text, wifi=None):
    nl='\r\n' if '\r\n' in text else '\n'
    headers=list(re.finditer(r'(?m)^\[([^\]\r\n]+)\][^\r\n]*(?:\r?\n|$)',text))
    assert len(headers)==len({m[1] for m in headers}), 'Duplicate sections'
    chunks={m[1]:text[m.start():headers[i+1].start() if i+1<len(headers) else len(text)] for i,m in enumerate(headers)}
    assert {'general','policy','server_remote','task_local'}<=chunks.keys()
    general=chunks['general']
    existing=re.findall(r'(?m)^\s*resource_parser_url\s*=\s*(\S+)',general)
    assert not existing or existing==['OX-node-prefix.js'], 'Existing parser requires review'
    if not existing:general=general.rstrip('\r\n')+nl+'resource_parser_url = OX-node-prefix.js'+nl+nl
    if wifi is not None:
        assert wifi and not any(c in wifi for c in ',:\r\n'), 'Invalid SSID'
        assert not re.search(r'(?m)^\s*ssid_suspended_list\s*=',general), 'Suspension conflicts with all-direct trigger'
        setting='running_mode_trigger = filter, filter, '+wifi+':all_direct'
        if re.search(r'(?m)^\s*running_mode_trigger\s*=',general):
            general=re.sub(r'(?m)^\s*running_mode_trigger\s*=[^\r\n]*',setting,general)
        else:general=general.rstrip('\r\n')+nl+setting+nl+nl
    chunks['general']=general
    chunks['policy']='[policy]'+nl+nl.join(policy_lines())+nl+nl
    resources=[];tags=[]
    for line in chunks['server_remote'].splitlines(keepends=True):
        stripped=line.strip()
        if stripped and not stripped.startswith(('[','#',';','//')):
            match=re.search(r'(?:^|,)\s*tag=([^,\r\n]+)',line)
            assert match and match[1].strip(), 'Every resource needs a unique tag'
            tag=match[1].strip()
            assert not any(c in tag for c in '[]·'), 'Unsupported resource tag delimiter'
            assert tag not in tags,'Duplicate resource tag'
            tags.append(tag)
            if re.search(r'(?:^|,)\s*opt-parser\s*=',line):
                line=re.sub(r'(?<=,)\s*opt-parser\s*=\s*[^,\r\n]+', ' opt-parser=true',line)
            else:line=line.rstrip('\r\n')+', opt-parser=true'+nl
        resources.append(line)
    assert tags,'No node resources'
    chunks['server_remote']=''.join(resources)
    if not any('OX-init-v9.js' in l and not l.lstrip().startswith(('#',';','//')) for l in chunks['task_local'].splitlines()):
        chunks['task_local']=chunks['task_local'].rstrip('\r\n')+nl+'# Run once manually before choosing nodes; not a scheduled task.'+nl+INIT+nl+nl
    updated=text[:headers[0].start()]+''.join(chunks[m[1]] for m in headers)
    return updated

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--source',type=Path,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--wifi')
    a=p.parse_args()
    original=a.source.read_bytes()
    updated=transform(original.decode('utf-8'),a.wifi)
    with a.out.open('xb') as f:
        os.chmod(a.out,0o600);f.write(updated.encode('utf-8'))
    assert a.source.read_bytes()==original
    print('Created private v9; original preserved, mode 600; install bundled scripts first.')

if __name__=='__main__':main()
