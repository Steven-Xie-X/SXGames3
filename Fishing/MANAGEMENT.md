# 钓鱼管理与部署

网站：https://steven-xie-x.github.io/SXGames3/Fishing/Fishing.html
Supabase：SXGames / tizztcgzrmatufrluylk。共享现有 Auth 账号，独立钓鱼数据；登录仅在上传成绩、保存昵称时需要。

## 当前发布状态
本版本新增连续平均排行榜、即时结算、离线成绩队列和约 20% 挑战障碍题。本机测试 78 项通过。服务端部署包含 statistics.sql、新增 144 道障碍题与 fishing-api v11。移动触摸和完全断网仍需在相应设备上体验确认。

## 发布顺序
1. 检查现有 fishing_runs / fishing_profiles / fishing_puzzles 和函数。先应用 supabase/statistics.sql，新增 fishing_events，保持 RLS 和服务端专用访问权限。
2. 执行本地 supabase/reef-seed.sql，增加 144 道障碍挑战题（每尺寸 48 道）。该文件包含题库答案，只用于受限数据库，不上传网站或源码包。已有 360 道普通挑战题保持可用。
3. 发布 fishing-api：index.ts、engine.mjs、statistics.mjs。verify_jwt=false 沿用既有配置；函数对 record/upload/profile 自行核验真实 Auth 用户、已确认邮箱和封禁状态。不要把服务端密钥写入网页。
4. GitHub main / Fishing/ 更新 Fishing.html、fishing-icon.svg、offline-bank.js、fishing-sw.js、MANAGEMENT.md、fishing-backend.zip；其余配置和 SDK 保持原文件。
5. 等待 Pages 成功，检查榜单四个按钮、三个尺寸、游客通关、真实账号自动/手动上传、断网继续及重新联网补传。不要上传 QA 分数到正式榜单。

## 计时、连续与上传
- 开始时间取题面显示时的本机时间；结束时间取本机完整作答成功时的时间。总用时为结束减开始，跨天、后台、关闭页面期间照常累计。成功后立即显示结算，网络核验和上传不阻塞结算。
- 逐局日志 fishing.events.v2 保存在本机，包括开始/结束时间、尺寸、顺序号、完整线路、放弃记录及上传标记；未上传的多次成绩不会被下一局覆盖。各规格独立序列。切换规格之前确认放弃当前未完成题会中断当前规格，未完成题也可以通过排行榜的“继续未完成的挑战”恢复。
- Best 为最佳单次；MO3 为连续 3 次算术平均；AO5 和 AO12 分别取连续 5 / 12 次，去掉一个最快和一个最慢，再平均其余 3 / 10 次。统计所有连续窗口的最佳值。放弃、缺失顺序、取消资格会中断；跨设备按同一账号、同一规格的时间顺序合并。旧成绩保留 Best，旧数据缺少完整放弃日志，不追溯计算平均。
- 同账号已登录联网时，完成、登录、网络恢复及每 30 秒尝试上传；排行榜内始终有“上传成绩”按钮。未登录时只保存本机，不弹出强制登录。上传需要排行榜昵称。
- 服务端验证完整线路；离线题额外核验唯一解。计时按用户要求接受本机起止时间，和在线成绩同榜展示，不额外标记离线。重复事件 ID 原子幂等；相同在线 run_id 只能登记一次。上传结果确认后才标记已上传，失败保留重试。
- 按记录所属账号上传；游客记录在第一次上传时归属当前账号，已归属记录不会被另一账号上传。本机存储清理会删除尚未上传的成绩与进度。

## 题库、离线与界面
- 在线先以 20% 概率选择障碍类，再按 25% / 25% / 50% 选择 fish_edge / fish_center / mixed 分类。候选不足时在可用类别回退，不保证短样本恰好 20%。礁石、珊瑚、水草共 1–3 格，分散分布；所有新增题均核验唯一解。
- 离线备用题 offline-bank.js 仅含题面，不含解答或题号：各尺寸 120 道，其中 24 道带障碍。随机选择时排除本机近期题面，仍约 20% 选择障碍。联网开局失败时可使用备用题。
- fishing-sw.js 仅缓存 Fishing/ 的游戏资源，不缓存账号和成绩 API。首次联网成功缓存后可离线刷新网站；直接打开本地 HTML 也能加载同目录备用题。未完成题可在排行榜恢复，初次进入和切换模式仍为空盘。
- 标签有钓鱼 SVG 图标和标题；“检查”改为“验证答案”。排行榜 Best / MO3 / AO5 / AO12 使用一排等宽分段按钮，当前项突出，下方显示当前说明和榜单。
- 棋盘及其 SVG 禁止触摸平移、滚轮滚动和原生拖拽；禁用浏览器滚动锚定，SVG 不接收独立指针事件，棋盘继续捕获完整绘线手势。
- 练习默认 6×6，支持鱼数随机/固定/范围。原普通练习难度与 20% 障碍上限例外策略保持不变。两种模式均可能出现“？”。
- 本机近期去重：练习 512 道，挑战每规格 80 道，忽略旋转和镜像。鱼有不同体型/颜色/朝向。双击整条清线，支持一次撤销恢复。

## 管理与验证
`node --test tests/*.test.cjs`。构建题库可运行 build-sized-bank.cjs、assemble-banks.cjs、build-reefs.cjs、build-offline.cjs；私有题库不随公开源码包发布。

管理员在 Supabase 后台可封禁 fishing_profiles.banned、撤销 fishing_events.disqualified / fishing_runs.disqualified、停用 fishing_puzzles.enabled。排行榜过滤封禁，撤销成绩还会截断相关平均窗口；不公开邮箱。

## 旧版数据库
首次安装依次应用 schema.sql、guest.sql、layout.sql、sizes.sql、statistics.sql。已有站点本次只增加 statistics.sql 和 reef-seed.sql。没有修改其他游戏、邮箱开关、SMTP 或共享 Auth 权限。

## 名称登录与移动交互更新

应用 name-login.sql：现有排行榜名称（忽略首尾空格和大小写）唯一。login_name 在服务端映射用户并通过 Supabase Auth 校验密码，仅在成功后返回该账号会话；失败不返回邮箱。每个来源每分钟最多 10 次名称登录，限制表和映射函数仅 service_role 可用。邮箱注册、登录与找回仍保留。me 接口仅向本人返回真实排行榜名称，排行榜显示名称及登录状态。

查看挑战答案时记录一次 abandoned，保留盘面和线路，并进入 assisted 作答状态。关闭答案不退出模式；再次查看不重复记放弃，完成后不上传有效成绩。结算保留用时与编号，新增再来一局。说明移入规则。排行榜标题居中，账号卡片与操作按钮统一布局。

棋盘触摸期间将 body 固定在原滚动位置，并在 document 捕获非 passive touchmove 阻止页面平移；手势结束/取消及窗口失焦恢复原样式和位置。fishing-sw 缓存版本升级 v5。
