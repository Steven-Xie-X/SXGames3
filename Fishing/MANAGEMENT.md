# 钓鱼账号与挑战管理

网页：`Fishing.html`、`fishing-config.js`、`supabase-client.js`（官方 npm UMD 2.95.0，文件内保留 MIT 许可）。练习可离线使用；账号、排行榜与计分挑战需要联网。

后端使用现有 SXGames 项目 `tizztcgzrmatufrluylk`，与其他游戏共用 Supabase Auth，钓鱼数据独立。没有修改原有站点默认 URL、邮箱确认开关或其他游戏的数据表。新增精确回跳地址：`https://steven-xie-x.github.io/SXGames3/Fishing/Fishing.html`。

线上仓库另提供 `fishing-backend.zip` 完整源码包（不含实际题库或秘密凭据）。解压后可先运行 `node build-sized-bank.cjs 6`、`node build-sized-bank.cjs 8`、`node build-sized-bank.cjs 10`，然后运行 `node assemble-banks.cjs` 生成本地测试题库，再运行测试。

## 部署及权限

- 数据库定义：先执行 `supabase/schema.sql`，再执行 `supabase/guest.sql`、`supabase/layout.sql`、`supabase/sizes.sql`。在项目 SQL Editor 执行；三表都启用 RLS，并撤销浏览器角色的直接访问。
- Edge Function：`supabase/functions/fishing-api/index.ts` 和 `engine.mjs`；固定使用 `@supabase/supabase-js@2.95.0`。需要平台提供 `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`，这些值不得放进网页或仓库。
- 函数网关关闭“Verify JWT with legacy secret”；昵称维护和成绩上传在函数内调用 `auth.getUser()` 核验真实用户。游玩、排行榜与完成题号查询不需要登录；游客挑战使用服务器签发的随机凭证，数据库只保存凭证摘要。
- 挑战题库 `supabase/private-bank.json` 只保存在本地管理目录和受限数据库中，不上传 GitHub Pages。通过 `build-sized-bank.cjs` 分尺寸生成，再运行 `assemble-banks.cjs` 汇总新题库，验证后导入 `fishing_puzzles`。新增题库不会修改已开始的挑战。
- 注册沿用项目现有邮箱设置。页面依据 Auth 返回的会话决定直接登录或提示确认邮件；密码找回使用 Supabase Auth。邮件发送额度、SMTP 和用户封禁由项目后台管理。

## 排名和挑战

挑战排行榜分为 6×6、8×8、10×10 三种规格，各规格分别取每人的最快一次；同用时按更早达成时间排列。表头为名次、玩家、最佳用时、达成时间。排行榜不公开邮箱。

挑战从服务端私有题库随机取题并做几何变换。首次打开、登录和切换模式都只显示空盘。排行榜内进入挑战模式后，再点击“随机新题”才出题。开始响应不包含答案或题号；只有服务器接受完整线路后才签发 6 位 `R` 开头的题号。此号可在练习模式“指定编号”复盘。服务器使用真实开始、完成核验时间计分，完成后锁定用时，后续登录和上传不增加用时。游客完成先记为 solved，不上榜；登录上传后才归属到该账号并记为 completed。未完成挑战 24 小时过期，同一网络来源每分钟最多 5 局、每天最多 100 局。来源只保存摘要。未通关时退出、换题、查看答案须先确认放弃，放弃后不能补交。通关后点击灯泡直接显示答案，不改变成绩。

浏览器已经持有题面，因此无法完全阻止外部求解器或他人代做；隐藏题号与答案接口阻止的是直接查询本次挑战答案，不是绝对的反作弊保证。

## 管理员操作

以下操作只能在 Supabase 管理后台执行，网页没有管理员权限。先核对用户或挑战 ID，再操作；不需要删除用户账号。

```sql
-- 暂停玩家挑战资格；同时从榜单隐藏其成绩。
update public.fishing_profiles set banned=true where user_id='替换为用户UUID';
-- 恢复资格。
update public.fishing_profiles set banned=false where user_id='替换为用户UUID';
-- 撤销某次异常成绩；排行榜自动回退到该玩家下一条有效最佳成绩。
update public.fishing_runs set disqualified=true where id='替换为挑战UUID';
-- 停用某道题；不影响已经开始的挑战。
update public.fishing_puzzles set enabled=false where bank_id='替换为题库ID';
```

挑战记录包含用户 UUID、题面、线路与时间，建议按需要制定保留期限并定期备份；不要在公开仓库导出用户表或活动题库。安全检查时确认匿名和已登录角色均没有 `fishing_runs` 写权限、`fishing_puzzles` 读权限和计分 RPC 执行权限。

## 验证

在管理目录运行：`node --test tests/*.test.cjs`。测试覆盖 300 道练习题、360 道挑战题的唯一性、挑战状态流转、服务端所有权检查、非法解答、伪造时间与跨域规则。实际部署后另检查排行榜返回 200、游客开始挑战返回 200、未登录上传成绩返回 401，并使用自己的账号走一次真实通关流程。

## 自由绘线与挑战布局

可从任意格、数字或鱼起线，线段两端可以续画并合并。沿已有线边拖动可擦除，每次拖动整体撤销。服务端仍核验按渔夫排列的完整路径。

挑战题库共 360 道，每个尺寸 120 道：fish_edge 30 道、fish_center 30 道、mixed 60 道，每个尺寸其中 40 道带有一位“？”渔夫。中心区域的边距为盘面大小除以 4 后向下取整，外围为最外圈；集中布局的鱼与数字各至少 75% 位于对应区域。抽题先按 25%／25%／50% 选择分类，再在分类内随机抽取并旋转或镜像。旧题停用，不删除历史挑战。

## 练习参数、编号和计时

练习默认 6×6，鱼数随机。设置可输入 2–10 的整数盘面大小，鱼数为“随机”、指定整数或范围（如 2-6），最多为总格数的一半。不支持的格式或不可行数量会在设置中提示；难以生成的有效组合会在限定时间后提示重试或增加鱼数。新题和指定编号均在放弃确认后立即清空旧盘，生成期间不计时，题面显示即开始。取消确认或编号输入会保留原题。

新生成编号为 6 位 P 开头的字母数字串，包含尺寸与实际鱼数；输入此编号可在不同设备复现。自定义短编号使用当前参数，分享链接同时携带完整生成参数。旧版分享链接仍使用旧版生成器。挑战服务端按尺寸筛选题库并计时，浏览器不提交用时。
