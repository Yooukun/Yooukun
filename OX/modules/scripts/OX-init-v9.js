/** Run MANUALLY once before customizing service selections. Never schedule this script. */
const oxInitialSelections = {
  '默认代理': 'proxy', '兜底策略': '默认代理',
  'OpenAI': '默认代理', 'Claude': '默认代理', 'Steam下载': 'direct',
  'Steam商店': '默认代理', 'PayPal': 'direct', 'Telegram': '默认代理',
  'X推特': '默认代理', 'YouTube': '默认代理', 'Netflix': '默认代理',
  'Disney': '默认代理', 'HBO': '默认代理', 'TikTok': '默认代理',
  '哔哩哔哩': 'direct', '网易云音乐': 'direct', '抖音': 'direct',
  '微博': 'direct', 'Riot游戏': 'direct', '测速': 'direct',
  'Pornhub': '默认代理', '韩国直播': '默认代理', 'Apple': 'direct',
  'Microsoft': 'direct', 'Google': '默认代理', '其他海外媒体': '默认代理',
  '国内服务': 'direct'
};
const oxNodeGroups = ['全部节点','香港','新加坡','日本','美国','台湾','德国','英国','韩国','澳大利亚','法国','瑞士','荷兰','印度'];

async function oxInitialize(api, prefs, notify) {
  const key = 'OX.v9.initial-selection.completed';
  if (prefs.valueForKey(key)) {
    notify('OX v9', '已初始化，本次没有修改任何选择', '之后的人工选择保持不变。');
    return 'skipped';
  }
  const before = await api.sendMessage({action: 'get_policy_state'});
  if (before.error || !before.ret) throw Error('Cannot read current policy state');
  for (const name of Object.keys(oxInitialSelections)) {
    if (!Array.isArray(before.ret[name]) || before.ret[name][0] !== name) throw Error('Current profile is not the expected OX v9');
  }
  if (!Array.isArray(before.ret['全部节点']) || before.ret['全部节点'][0] !== '全部节点') throw Error('Expected regional OX v9 profile');
  const targets = {...oxInitialSelections};
  const empty = [];
  for (const name of oxNodeGroups) {
    const current = before.ret[name];
    // Native static groups initially select their first candidate. Keep that concrete node;
    // the script neither invents a node nor changes an existing regional selection.
    if (Array.isArray(current) && typeof current[1] === 'string' && current[1].includes(' · ') && / \[[0-9a-f]{16}\]$/.test(current[1])) {
      targets[name] = current[1];
    } else {
      empty.push(name);
    }
  }
  if (empty.includes('全部节点')) throw Error('Update parsed node resources before initialization');
  const change = Object.fromEntries(Object.entries(targets).filter(([name, target]) => before.ret[name][1] !== target));
  if (Object.keys(change).length) {
    const applied = await api.sendMessage({action: 'set_policy_state', content: change});
    if (applied.error) throw Error('Policy initialization failed');
  }
  const after = await api.sendMessage({action: 'get_policy_state'});
  if (after.error || !after.ret || !Object.entries(targets).every(([name, target]) => Array.isArray(after.ret[name]) && after.ret[name][1] === target)) {
    throw Error('Could not verify all selections; completion flag not saved');
  }
  if (!prefs.setValueForKey('true', key)) throw Error('Could not save completion flag');
  notify('OX v9', '初始选择已设置，之后不会重复重置', empty.length ? '这些地区尚无有效候选，请检查：'+empty.join('、') : '地区组已有节点选择；现在可自由修改，之后会保留。');
  return 'initialized';
}

if (typeof $configuration !== 'undefined') {
  oxInitialize($configuration, $prefs, $notify)
    .then(() => $done())
    .catch(() => {
      $notify('OX v9', '初始化未完整验证', '请确认使用v9，并手动核对选择；没有保存完成标记。');
      $done();
    });
}
if (typeof module !== 'undefined') module.exports = {oxInitialize, oxInitialSelections, oxNodeGroups};
