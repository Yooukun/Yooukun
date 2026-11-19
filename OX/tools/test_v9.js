const assert = require('assert');
const rename = require('../modules/scripts/OX-node-prefix.js');
const {oxInitialize, oxInitialSelections, oxNodeGroups} = require('../modules/scripts/OX-init-v9.js');

const fixture = (host, tag='Japan 01', extra='') => `anytls=${host}:443, password=synthetic-secret, over-tls=true, udp-relay=true${extra}, tag=${tag}`;
const tags = body => body.split(/\r?\n/).filter(l => /^anytls=/.test(l)).map(l => l.match(/, tag=(.*)$/)[1]);
const inputs = [fixture('one.invalid'), fixture('two.invalid')];
const renamed = rename({tag:'airport_new', content:inputs.join('\n'), info:'unused-test-header'});
assert.equal(tags(renamed.content).length, 2);
assert.equal(new Set(tags(renamed.content)).size, 2);
assert.deepStrictEqual(tags(rename({tag:'airport_new',content:inputs.slice().reverse().join('\n')}).content).sort(), tags(renamed.content).sort());
assert.equal(rename({tag:'airport_new',content:renamed.content}).content,renamed.content);
assert(!rename({tag:'mono',content:fixture('legacy.invalid','mono · 日本 · Tokyo 1')}).content.includes('mono · mono ·'));
assert.equal(renamed.info,'unused-test-header');
const changedPassword = rename({tag:'airport_new',content:inputs[0].replace('synthetic-secret','new-synthetic-secret')});
assert.notEqual(tags(changedPassword.content)[0], tags(renamed.content)[0]);
assert.notEqual(tags(rename({tag:'airport_other',content:inputs[0]}).content)[0],tags(renamed.content)[0]);
assert.equal(tags(rename({tag:'airport_new',content:inputs[0]+'\n'+inputs[0]}).content).length,1);
const metadata = rename({tag:'airport_new',content:fixture('info.invalid','200.18 GB | 200 GB')+'\n'+fixture('info.invalid','Expire Date：2027/03/28')+'\n'+inputs[0]});
assert.equal(tags(metadata.content).length,1);
assert(metadata.content.includes('# OX subscription status: 200.18 GB | 200 GB'));
assert(!rename.isMetadata('GB Tokyo 01'));
assert(rename({tag:'dollar',content:fixture('one.invalid','$&$1日本')}).content.includes('$&$1日本'));
assert.equal(rename({tag:'airport_new',content:'# comment\r\n'+inputs[0]+'\r\n'}).content.split('\r\n').length,3);
const expanded = rename({tag:'airport_new',content:inputs.join('\n')+'\n'+fixture('three.invalid')});
assert(tags(expanded.content).includes(tags(renamed.content)[0]));
assert.throws(()=>rename({tag:'',content:inputs[0]}));
assert.throws(()=>rename({tag:'bad,name',content:inputs[0]}));
assert.throws(()=>rename({tag:'airport_new',content:'proxies:\n- name: example'}));
assert.throws(()=>rename({tag:'airport_new',content:'[general]\nserver_check_url=example'}));
assert.throws(()=>rename({tag:'airport_new',content:'anytls=one.invalid:443, password=x'}));
assert.throws(()=>rename({tag:'airport_new',content:''}));
function withoutTag(line) { return line.split(',').filter(x => !/^\s*tag\s*=/.test(x)).join(','); }
assert.deepStrictEqual(renamed.content.split('\n').map(withoutTag),inputs.map(withoutTag));

async function checkInit() {
  const storage = {}; let writes = 0; let calls = 0;
  const state = Object.fromEntries(Object.keys(oxInitialSelections).map(k=>[k,[k,'old-selection']]));
  for (const name of oxNodeGroups) state[name]=[name,'airport_new · native-first-node [0123456789abcdef]'];
  state.proxy = ['proxy','synthetic-node'];
  const api = {sendMessage:async msg=>{
    calls++;
    if(msg.action==='get_policy_state') return {ret:state};
    assert.equal(msg.action,'set_policy_state'); writes++;
    assert(!('proxy' in msg.content));
    for (const [name,target] of Object.entries(msg.content))state[name]=[name,target];
    return {ret:state};
  }};
  const prefs = {valueForKey:k=>storage[k],setValueForKey:(v,k)=>{storage[k]=v;return true;}};
  assert.equal(await oxInitialize(api,prefs,()=>{}),'initialized');
  assert.equal(writes,1);
  state.OpenAI=['OpenAI','manually-selected-node'];
  state['香港']=['香港','airport_other · manually-selected-hk [fedcba9876543210]'];
  const previousCalls=calls;
  assert.equal(await oxInitialize(api,prefs,()=>{}),'skipped');
  assert.equal(calls,previousCalls);
  assert.equal(state.OpenAI[1],'manually-selected-node');
  assert.equal(state['香港'][1],'airport_other · manually-selected-hk [fedcba9876543210]');
  assert.equal(state.proxy[1],'synthetic-node');
  assert.equal(state['日本'][1],'airport_new · native-first-node [0123456789abcdef]');
  await assert.rejects(()=>oxInitialize({sendMessage:async()=>({ret:{}})},{valueForKey:()=>null},()=>{}));
  console.log('PASS v9 naming: stable/reordered/new resources, identity, idempotency, credentials preserved; initialization once and manual selection retained.');
}
checkInit().catch(e=>{console.error(e);process.exitCode=1;});
