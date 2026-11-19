# OX Quantumult X 自有配置与规则库

## v9（2026-11-19）

2026-11-19完成42组地区共享结构、通用节点命名与一次性初始化；本次已获用户确认发布。
策略、解析器、初始化和设备验收方法见 [v9说明](docs/V9.md)。

公开发布已完成，33 个运行时资源的匿名下载与 SHA-256 校验全部通过，见 RELEASE_STATUS.md。
可使用 export --remote-ready 生成正式个人远程配置；设备实际导入、节点及脚本效果仍待验证。

由旧个人配置的服务覆盖与近期配置的节点分组整合而来。手机使用本仓库发布的规则，
上游只作为候选资料，由维护者决定何时更新。首版为待设备验收版本。

公开分发位置：Yooukun/Yooukun 仓库的 yoh_96 分支、OX/ 目录。
所有发布规则与脚本均使用该公开目录的 Raw 地址，私人订阅、DNS 和证书不进入公开仓库。
原 yoh_96 私有仓库继续保持私有，作为维护副本；公共仓库根目录的五份旧规则已由 OX/rules 替代，历史可从 Git 恢复。

## 文件

| 路径 | 用途 |
|---|---|
| profiles/quantumultx.conf | 公共模板，不含节点凭证；需填私人订阅才能使用 |
| rules/*.list | 发布规则，含服务集合和 Priority 具体域名例外 |
| sources/local/ | 人工补充，后续日常维护入口 |
| sources/exclusions.json | 自有排除决定 |
| sources/upstream/ | 固定上游原文及 GPL-2.0 许可 |
| sources/build-report.json | 规则数量、删除原因、重复及包含关系 |
| sources/legacy-link-audit.json | 旧公开链接的当次可用性检查 |
| modules/ | MITM、实验脚本模块、本地版本及许可说明 |
| tools/ | 构建、校验、更新比较和本地个人配置导出 |

## 配置设计

v9共42组，次序为功能入口、服务、地区。服务候选为默认代理、direct、自动优选、13个地区、全部节点。
地区从所有资源中按节点原名（国家/旗帜/常见城市）匹配，未知或冲突标签留在全部节点。
每个资源需唯一名称并开启opt-parser=true；先安装本地OX-node-prefix.js。非QX节点格式需要另行转换。
默认代理仅跟随内置proxy；自动优选为url-latency-benchmark。地区组/全部节点为手动共享选择，多个服务跟随同组时一起变化。
OpenAI、Claude初始跟随默认代理，不限制国家。初始选择用手动一次性任务，之后不重复覆盖人工选择。
地区名不代表实测出口位置，也不保证服务可用；仍需导入和真实请求验收。
Apple、Microsoft、国内服务、抖音、微博、网易云、Steam 国内下载等优先直连；Steam 商店另行选择。
PayPal 默认直连，可手动固定节点；未知流量交给兜底策略。
Pornhub 策略仅对应 Pornhub 站点和已收录的相关 CDN，不再使用“成人站点”泛称。
Riot游戏涵盖多个产品与共用域名，但不是全部游戏流量；边界见 sources/riot-coverage.md。
mono仍可作为独立节点资源引用，不导入供应商策略；v9个人迁移保留用户原有资源地址、名称与启用状态。公开模板不含私人订阅。
TikTok与其他服务提供相同的地区共享选项，初始跟随默认代理，不强制日本出口。
不启用旧版 TikTok 重写或额外 MITM。切换出口不保证账号地区或推荐内容立即改变，各地区需实机测试。
采用v9结构需导入个人v9和安装两个本地脚本；只更新远程规则不会改变旧conf的策略组。

公共模板提供通用 DoH 示例；个人导出保留近期配置的 DNS alias、自定义 DoH 和节点订阅，
避免未经验证地改变当前接入条件。并未认定这套私人 DNS 最优，也未测试其可达性。
公共模板不包含个人Wi-Fi、证书、订阅、私有DNS；v9个人迁移按授权保留原有证书、DNS与模块状态。
策略组图标已恢复并镜像，映射、2100 张可复用图标及来源限制见 icons/；运行时使用本仓库链接。图标不影响分流，图片不适用规则文件的 GPL 授权。
MITM 和脚本功能见 modules/README.md，两项实验模块默认关闭；旧 TikTok 重写仅归档。

## 本地校验

```sh
python3 tools/manage.py build
python3 tools/manage.py validate
python3 tools/test_rules.py
node tools/test_scripts.js
```

校验不需要订阅凭证，不发起节点连接。域名测试是顺序匹配模型，不能替代 Quantumult X 实机验证。

## 生成个人导入版

```sh
python3 tools/manage.py export --current /absolute/path/current.conf --out /absolute/path/private-output
```

生成两个权限为 0600 的文件：远程规则版引用公开 OX 目录；内置规则版直接包含同一套规则，便于首次导入和回退。
两者仍需节点订阅及网络，内置版只是不依赖规则下载。个人配置不能提交 Git。
首次导入可使用内置版；确认登录、DNS、AI、视频、下载和局域网正常后再切换远程版。

## 更新流程

逐列表首选/备选、文件活跃度核验和“一句话更新”的边界见 [来源维护表](sources/UPDATE-SOURCES.md)。
TikTok/DouYin 继续采用blackmatrix基线与人工补充/排除；Semporia仅作对照，不整表替换。
另需运行 `python3 tools/test_selected_sources.py`，确保对照源未混入发布规则，且共享snssdk.com优先直连。

```sh
python3 tools/manage.py snapshot --revision <完整40位提交SHA> --target candidate
python3 tools/manage.py build --root candidate
python3 tools/manage.py validate --root candidate
python3 tools/compare.py candidate
```

候选不会自动覆盖发布规则。来源失败或空文件会停止；明显删除会在比较时报警。
审阅本地排除、域名归属和差异后，才迁入 sources/upstream、manifest 并重新构建发布。
没有设置定时抓取、后台自动推送或 GitHub 定时任务。
日常也可只根据官方资料或设备请求记录维护 sources/local，不要求持续同步同一个上游。

## 设备验收与回退

保存近期原配置，在手机导入内置版后：

1. 检查节点订阅成功、地区组非空，OpenAI/Claude 分别选定节点。
2. 对照请求记录核实国内网页、AI 登录/对话、YouTube/Netflix 播放、TikTok/抖音分离。
3. 检查 Steam 商店和下载分别命中，Riot 登录与游戏 UDP、局域网访问正常。
4. 逐项开启实验 MITM 模块；Netflix 评分还需要私人 OMDb key。
5. 出现异常先关闭相应模块或切回原配置；Git 回退采用新提交恢复规则，不强制改写分支历史。

许可证按来源分开：规则衍生数据 GPL-2.0；yichahucha 脚本及修改版 GPL-3.0。
来源原文、许可证和修改工具均随库提供。其他新增维护工具和说明按 MIT 发布，见 LICENSE-tools。
