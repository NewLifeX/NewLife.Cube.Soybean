# Soybean 皮肤设计说明（魔方第三代 SPA）

> 版本：v1.1 | 日期：2026-12-20
> 对应设计稿：[Soybean-设计稿.html](Soybean-设计稿.html)
> 依据：《皮肤功能清单》《设计稿基线 README》（两者位于 NewLife.Cube 仓库 `Doc/UI设计`，当前未随本仓库发布，故按名称引用）、《[需求文档](../../../需求文档.md)》《[架构设计](../../../架构设计.md)》
> 代码基线：`NewLife.Cube.Soybean/web`（Vue 3.5.47 + Element Plus 2.14.9 + Soybean Admin 1.4.0 + `@newlifex/cube 0.3.0-beta.20261219164719`）

> **版本更新（2026-12-20）**：新增第 8 节「UserNav 用户导航」设计规格与第 10 屏；`/profile/tenants` 落地为常量路由；设计稿改为**离线单文件**（内联 Element Plus CSS、FontAwesome 字体与 ECharts）。v1.0 的九屏内容与功能覆盖保持不变；本稿只覆盖设计，不包含生产代码。

> **版本更新（2026-12-04）**：仓库已升级 element-plus **2.14.9**、vue **3.5.47**、vue-router **5.6.1**、pinia **4.1.0**、echarts **6.1.0**、vue-i18n **11.4.25**、UnoCSS **66.13.0**、vue-tsc **3.3.14**；TypeScript 5.9.3 与 rolldown-vite 7.3.1 已是当前最新。设计稿 CDN 已同步为 Element Plus 2.14.9。pnpm build 与 32 个单测通过。

## 1. 概述与定位

Soybean 皮肤是**均衡型**第三代 SPA：布局、组件密度、可配置性没有明显偏科，当前功能完成度约 **67.5%**，是九个皮肤中综合最均衡的一个。本设计稿不推翻现有实现，只在现有 Soybean 壳层上补齐 6 项缺口，并给尚未实现的页面一个可直接照做的视觉与交互规格。

**本稿要解决的问题**

| 缺口 | 现状 | 本稿给什么 |
| --- | --- | --- |
| B-04 租户切换 | 登录页支持 `?tenant=`，壳层没有切换器 | 顶栏租户胶囊 + 下拉（当前租户、可切换列表、系统管理后台入口、切换说明） |
| C-09 清空/备份/恢复 | 列表高级菜单只有导出/导入 | 开发模式 + 系统管理员可见的备份、备份导出、恢复、清空表，全部二次确认 |
| C-07 Json/Zip 导入 | `entity-list.vue` 的 `accept` 只有 `.xls,.xlsx,.csv` | 一个入口自动识别 Excel/Csv/Json/Zip，成功/失败行与失败明细下载 |
| F-02 消息中心 | 只有顶栏铃铛（`/Cube/Notice/Unread`） | 独立消息中心：分类、已读、时间/关键字筛选、处理/删除、偏好、SSE 与降级、设备注册 |
| H-05 文件管理 | 无 SPA 页面；Cube 侧只有 MVC Action | 目录浏览、上传、下载、压缩/解压、复制、移动、删除，含 `EnableFileManager` 门控说明 |
| H-06 定时作业/部件/通知发送 | 仅有通用实体页与部件页的零散入口 | 定时作业列表（Cron/下次执行/立即执行/日志）、工作台部件、通知发送与投递记录 |

**范围**

- 覆盖《皮肤功能清单》A-01 ~ J-05 的十屏：登录与账号、壳层与导航、列表、表单与详情、工作台、通知、个人中心与安全、用户导航、系统管理、状态页（第 10 屏见第 8 节）。
- 设计稿即规格：结构、字段、状态、交互可直接映射到 `web/src` 的文件。
- 不新增接口：所有带接口说明的位置只使用现有端点（含现状实现端点与清单约定端点，两者不一致处已注明）。

**非目标**

- 不改代码、不跑构建、不提交 git；本任务只产出设计稿与本文。
- 不覆盖 MVC 皮肤、不设计移动原生 App。
- 不把 `@visactor/vue-vtable` 引入标准实体列表：列表统一 `el-table`，vtable 只用于仪表盘/透视场景。

**主色说明（重要）**

仓库 `web/src/theme/settings.ts` 的 `themeSettings.themeColor` 是 **`#646cff`（靛紫）**，不是绿色。设计稿严格读取该值；若产品希望 Soybean 使用绿色系，需要改 `themeColor`（并同步 `otherColor` 与登录页渐变），否则不要按“绿色皮肤”验收。

## 2. 技术栈与版本

| 层 | 选型 | 版本（仓库现状） | 设计稿中的处理 |
| --- | --- | --- | --- |
| 框架 | Vue | 3.5.31 | — |
| 组件库 | Element Plus | `^2.13.6`（当前可解析到 2.14.9） | CDN 固定 **2.13.6**，与 lockfile 对齐 |
| 模板 | Soybean Admin（`@sa/elp`） | 1.4.0 | 布局尺寸与主题令牌直接取自模板 |
| 构建 | Vite（rolldown-vite） | 7.3.1 | — |
| 语言 | TypeScript | 5.9.3 | — |
| 原子样式 | UnoCSS | 66.6.7 | 设计稿用结构化 CSS 表达；落地用 UnoCSS 语义类 |
| 状态 | Pinia | 3.0.4 | 壳层/主题/标签/用户状态 |
| 路由 | vue-router | 5.0.4 | 常量路由 + 菜单动态路由 |
| 多语言 | vue-i18n | 11.4.14 | 中文界面 + 词表；字段标题由后端下发 |
| 图表 | ECharts | 6.0.0（设计稿 CDN 6.1.0） | 工作台监控/登录趋势、列表图表 |
| 透视表 | @visactor/vue-vtable | 1.25.0 | 只在仪表盘示意；设计稿用静态表格并注释 |
| 共享包 | @newlifex/cube | 0.2.0 | API/字段/列表编排/工作台/多标签/词表 |
| 代码生成 | @elegant-router/vue | 0.3.8 | 路由与页面注册 |
| 图标 | Iconify（`@iconify/vue`、`unplugin-icons`、`vite-plugin-svg-icons`） | 5.0.0 / 23.0.1 / 2.0.1 | 设计稿用 FontAwesome 6.7.2 + 内联 SVG 替代，注释标注 |

### 2.1 Element Plus 2.13.6 vs 2.14.9

- `package.json` 写的是 `^2.13.6`，当前 `pnpm-lock.yaml` 固定 **2.13.6**；执行 `pnpm update` 或删除 lockfile 才会升到 2.14.9。设计稿 CDN 固定 2.13.6，与 lockfile 一致。
- 2.14.x 对 Select/Dialog/Tag 的内部 DOM 与 CSS 变量有调整。设计稿为了静态可读，使用了 `.el-input__wrapper`、`.el-select__wrapper`、`.el-table__cell` 等结构类；**实现时只使用组件，不复制这些内部类选择器**。
- 升级 2.14.9 后需要回归：下拉宽度与箭头、标签色、弹窗圆角/阴影、暗色下的输入框边框。

### 2.2 图标与 vtable

- 仓库图标是 Iconify（如 `mdi:view-dashboard-outline`）；设计稿用 `fa-solid`/`fa-brands` 与内联 SVG 表达同一语义，落地时一一替换。
- `@visactor/vue-vtable` 只用于工作台/透视场景；标准实体列表保持 Element Plus 表格，避免两套表格的排序、选择、列设置行为分叉。设计稿中的 vtable 以静态表格示意并在注释说明。

## 3. 设计令牌

设计稿在 `:root` 中定义，暗色在 `html.dark` 覆盖；实现时迁移为 `web/src/theme/settings.ts` 与 `styles/scss` 变量，并映射到 Element Plus 的 `--el-*`。

### 3.1 颜色

| 令牌 | 浅色 | 暗色 | 用途 |
| --- | --- | --- | --- |
| `--brand` | `#646cff` | 同左 | 主色，来自 `themeColor` |
| `--success` | `#52c41a` | 同左 | 成功/启用/在线 |
| `--warning` | `#faad14` | 同左 | 警告/待处理 |
| `--danger` | `#f5222d` | 同左 | 危险/删除/错误 |
| `--info` | `#2080f0` | 同左 | 中性信息 |
| `--bg-page` | `rgb(247 250 252)` | `rgb(18 18 18)` | 页面底色（`tokens.layout`） |
| `--bg-card` | `#fff` | `rgb(28 28 28)` | 卡片/容器（`tokens.container`） |
| `--bg-muted` | `rgb(245 247 250)` | `rgb(43 43 43)` | 表头/只读/分组 |
| `--border` | `rgb(229 231 235)` | `rgb(58 58 58)` | 卡片与控件边框 |
| `--border-light` | `rgb(240 242 245)` | `rgb(48 48 48)` | 分隔线 |
| `--text-1` | `rgb(31 31 31)` | `rgb(224 224 224)` | 主文 |
| `--text-2` | `rgb(96 98 102)` | `rgb(176 176 176)` | 次文 |
| `--text-3` | `rgb(144 147 153)` | `rgb(138 138 138)` | 辅助文/占位 |

派生色不单独维护：`--el-color-primary-light-3/5/7/8/9` 与 `dark-2` 用 `color-mix()` 基于主色与卡片底色计算，暗色自动重算。

### 3.2 字体与间距

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--font-sans` | `"PingFang SC", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", sans-serif` | 正文 |
| `--font-mono` | `ui-monospace, SFMono-Regular, Consolas, monospace` | Id、IP、Cron、接口 |
| `--fs-page-title` | `20px` | 页面标题 |
| `--fs-card-title` | `16px` | 卡片标题 |
| `--fs-body` | `14px` | 正文 |
| `--fs-caption` | `12px` | 辅助说明 |
| `--sp-1` ~ `--sp-6` | `4 / 8 / 12 / 16 / 24 / 32px` | 间距阶梯 |
| `--radius-sm` / `--radius` / `--radius-lg` | `4 / 8 / 12px` | 小标签 / 按钮与卡片 / 弹层 |

### 3.3 壳层尺寸与阴影

| 令牌 | 值 | 来源 |
| --- | --- | --- |
| `--header-h` | `56px` | `themeSettings.header.height` |
| `--tab-h` | `44px` | `themeSettings.tab.height` |
| `--sider-w` | `220px` | `themeSettings.sider.width` |
| `--sider-collapsed-w` | `64px` | `themeSettings.sider.collapsedWidth` |
| `--footer-h` | `48px` | `themeSettings.footer.height` |
| `--shadow-header` | `0 1px 2px rgb(0 21 41 / 8%)` | `tokens.light.boxShadow.header` |
| `--shadow-sider` | `2px 0 8px 0 rgb(29 35 41 / 5%)` | `tokens.light.boxShadow.sider` |
| `--shadow-tab` | `0 1px 2px rgb(0 21 41 / 8%)` | `tokens.light.boxShadow.tab` |
| `--shadow-pop` | `0 8px 24px rgb(15 23 42 / 12%)` | 弹层/抽屉/浮层 |

### 3.4 组件约定

- 卡片：`1px` 细边框 + 8px 圆角，不叠加卡片阴影；只有顶栏、侧栏、标签栏与浮层用阴影。
- 按钮：主按钮实心主色；次按钮描边；危险操作用 `danger` 实心或 `is-plain`；禁用统一 `is-disabled`（透明度 55% + `not-allowed`）。
- 表格：表头 `--bg-muted`，行高约 40px，数字列右对齐 + `tabular-nums`；统计行与表同列格式。
- 标签：默认 22px 高；状态标签用语义色，权限位用虚线等宽徽标（`0x02`）。
- 焦点：`:focus-visible` 统一 2px 主色描边，图标按钮必须带 `aria-label`。

## 4. 十屏说明

| 屏 | 锚点 | 覆盖功能 | 本稿重点 |
| --- | --- | --- | --- |
| 登录与账号 | `#screen-login` | A-01 ~ A-08、J-01 | 能力开关、错误/限流、图形验证码、MFA、OAuth/SSO、注册/找回/激活同屏示意 |
| 壳层与导航 | `#screen-shell` | B-01 ~ B-10、I-01、J-01/J-02 | 多标签、折叠/抽屉、菜单搜索、面包屑、主题配置、语言、**租户切换**、AI 助手 |
| 列表页 | `#screen-list` | C-01 ~ C-13、J-02/J-04 | 全 ItemType、列设置、**Json/Zip 导入**、**清空/备份/恢复**、列表/图表切换、统计行 |
| 表单与详情 | `#screen-form` | D-01 ~ D-06、J-02/J-04 | 全 ItemType、分组页签、条件显示/必填、字段错误、虚拟字段、未保存确认、设置中心 |
| 工作台 | `#screen-workbench` | E-01 ~ E-03、H-06 | KPI/监控/登录趋势、快捷入口、个人信息、系统信息、卡片布局编辑、AI 诊断 |
| 通知 | `#screen-notify` | F-01 ~ F-04、H-06 | 铃铛、**消息中心**、SSE/降级、偏好、设备注册、**通知发送/模板/投递记录** |
| 个人中心与安全 | `#screen-account` | G-01 ~ G-03、A-08 | 资料、账号信息、第三方绑定、联系方式验证、改密、MFA/备用码、注销确认 |
| 系统管理 | `#screen-admin` | H-01 ~ H-07 | 权限树、用户角色、设置中心、**文件管理**、**定时作业**、数据库/值集/部件/通知发送、降级页 |
| 状态页 | `#screen-status` | B-08、J-02 ~ J-05 | 403/404/500、加载/空/错误、401/429、离线、Toast、危险确认、权限与焦点、XSS |

### 4.1 登录与账号（A-01 ~ A-08）

- 左侧品牌区展示站点名（`/Cube/Site`）与四项能力，右侧登录卡片；窄屏隐藏品牌区，只留表单。
- 密码登录：账号、密码、图形验证码、记住登录；错误示例为“还可尝试 4 次”，限流示例为 5 次/5 分钟。
- 页签由 `LoginConfig.login.*` 驱动；未启用的方式不渲染。
- 底部能力胶囊标注 password / mobile / mail / register / MFA / OAuth / tenant 的开关状态。
- 同屏下方四张迷你卡：注册（三种方式 + 发码）、找回密码（邮箱/手机 + 两步）、激活（链接 + 验证码）、MFA（6 位输入 + 备用码）。
- OAuth 回跳未绑定账号进入注册并预填（`/Auth/OAuthPendingInfo`）；SSO 入口走 `/Sso/Login/{provider}`。

### 4.2 壳层与导航（B-01 ~ B-10）

- 布局：`vertical`，header 56、tab 44（chrome）、sider 220/折叠 64、footer 48；浅色侧栏与细边框卡片。
- 顶栏从左到右：Logo、折叠按钮、面包屑、菜单搜索、全屏、语言、明暗、主题配置、铃铛（5 条未读）、**租户胶囊**、用户菜单。
- 多标签：首页固定不可关；当前页带绿色点；右键菜单含关闭当前/其它/全部/刷新；`sessionStorage` 恢复。
- 菜单搜索：`Ctrl K` 唤起，显示名/地址/拼音全拼/首字母命中，键盘上下/Enter/Esc。
- 主题配置抽屉：主题模式（亮/暗/跟随系统）、灰色/色弱、四种布局、深色侧栏、主色、页面功能开关、复制/重置配置。
- 租户切换：当前租户、可切换租户列表（成员数）、系统管理后台入口；切换后重新加载菜单、权限与页面数据（`POST /Auth/SwitchTenant`）。
- 侧栏折叠示意：64px 只留图标，悬停气泡显示菜单名。
- 移动端：≤992px 侧栏收起为抽屉（本稿在手机外框中展示遮罩 + 抽屉），内容单列、表格横滚、操作列收敛为“更多”。

### 4.3 列表页（C-01 ~ C-13）

- 查询区：关键词、状态、角色、部门、注册时间区间、手机号；更多条件（邮箱/地区/余额/时长）；查询/重置/展开。
- 工具栏：新增（0x02）、批量删除（0x08）、高级、刷新、图表、列设置、清空表（Dev，仅开发模式 + 系统管理员）；右侧提示“无权限按钮不渲染”。
- 表格覆盖：主键、链接、头像（图片）、Map 角色、部门、布尔开关、枚举、数字、金额、百分比、时长、日期时间、大文本省略、多值标签；统计行与表同列格式。
- 批量条：已选 3 项、批量启用/停用、删除选中、条件删除说明。
- 列设置：显隐、拖动/上下移、恢复默认、保存；localStorage 持久化。
- 导入：拖拽/选择 `.xlsx/.csv/.json/.zip`，Zip 内文件按实体匹配；成功 1,186 / 失败 18，失败行明细与下载。
- 清空/备份/恢复：备份、备份导出、恢复、清空表；备份文件列表；清空需输入表名确认。
- 图表：`/charts` 返回 ECharts 配置数组，列表/图表切换，首图整行其余两列，切回列表释放实例。
- 危险操作：批量删除、删除全部、清空表均二次确认；`Delete` 权限位控制可见。

### 4.4 表单与详情（D-01 ~ D-06）

- 整页表单 `/Admin/User/Edit/1024` 与弹窗共用 `EntityFormDialog`；按 `Category` 分页签，默认选中首个可编辑页签。
- 基础信息：用户名（主键只读）、昵称（必填）、密码（留空不改）、状态开关、性别、生日、部门树、角色 Map 多选、邮箱（错误示例）、手机（已绑定）、头像上传、余额、折扣、时长。
- 扩展信息：颜色、图标、Json（格式错误示例 + 格式化）、Markdown、HTML 富文本、大文本、附件、虚拟字段、`visibleWhen` 排序、`requiredWhen` 关闭 MFA 原因。
- 校验：必填、格式、JSON 合法性；后端 `fieldErrors` 定位后切页签并聚焦；未保存离开确认。
- 附件：`POST {base}/attachments`；头像回填 `/Cube/Avatar?id=`；文件预览/下载。
- 设置中心：5 个单对象配置（Core/Sys/Star/XCode/Cube）+ 4 个列表型配置（SmsConfig/MailConfig/OAuthConfig/AccessRule），标题取后端 `entity.displayName`，保存 `PUT /api/Admin/{controller}`。

### 4.5 工作台（E-01 ~ E-03）

- 欢迎横幅：问候、日期、角色、调整布局、系统诊断。
- KPI：今日登录、在线用户、新增用户、待处理通知。
- 部件：服务器监控（CPU/内存折线）、登录趋势（成功/失败柱状）、快捷入口、我的信息、内容卡、系统信息。
- 布局编辑：拖动排序、隐藏/恢复、保存布局、恢复默认；已隐藏卡片区。
- AI 诊断：管理员触发 `/api/Admin/Index/AiDiagnose`，SSE 逐段输出；报告只读、不回传敏感配置。

### 4.6 通知（F-01 ~ F-04 + H-06 通知发送）

- 铃铛下拉：未读 5 条、最近消息、全部已读、查看全部。
- 消息中心三栏：分类（全部/系统/任务/审批/告警/安全/作业 + 计数）、列表（关键字/已读/时间筛选、未读点、分类标签）、详情（正文、处理结果、标记已处理/已读/删除）。
- 实时流：SSE 已连接 + 最后心跳；不可用时降级为 60s 轮询（`/Notify/Count` + `/Notify/Recent`）。
- 偏好：分类 × 渠道（站内/邮件/短信/AppPush）；站内信始终保留。
- 移动端设备：注册/注销 `RegisterDevice`/`UnregisterDevice`。
- 通知发送：bizId、接收范围/接收人、模板、标题、内容、渠道；模板列表；投递记录与失败重试。权限位 Insert 0x02。

### 4.7 个人中心与安全（G-01 ~ G-03）

- 个人中心：封面 + 头像 + 显示名 + 角色 + 在线；登录次数、最后登录、IP、注册时间；资料编辑；账号信息；第三方绑定/解绑。
- 安全中心：邮箱/手机验证状态与更换、修改密码（强度条）、MFA 已开启（二维码 + 密钥 + 备用码）、登录设备与会话。
- 注销账号：红色危险区 + 输入用户名二次确认；后端 `/Auth/CloseAccount`。

### 4.8 系统管理（H-01 ~ H-07）

- 12 个磁贴入口：角色权限、用户角色、设置中心、文件管理、数据库、值集、工作台部件、定时作业、通知发送、菜单管理、在线用户、操作日志。
- 角色权限树：菜单树 + 权限位（0x01~0x20），全选/清空、保存 `SavePermission`；按菜单勾选操作权限。
- 用户角色：主角色 + 角色组，提交 `{ roleId, roleIds }`。
- 文件管理：`EnableFileManager` 门控提示；上传、新建文件夹、下载、压缩、解压、复制、移动、删除；目录面包屑；列表含文件夹/图片/Zip/GZip/SVG。
- 定时作业：名称、Cron（6 字段，支持分号多表达式）、下一次执行、上次结果、启用开关、立即执行、日志；`ExecuteNow` 将 NextTime 置为当前并唤醒 JobService。
- 设置中心：9 项配置；系统名称、默认语言、开放注册、文件管理开关示例。
- 数据库/值集/部件/通知发送：各自入口、统计与现有 API。
- 降级页：无 `/meta` 或接口型控制器显示说明与接口清单，提供返回首页/接口文档，不白屏/404。

### 4.9 状态页（B-08 / J-02 ~ J-05）

- 403（无权限 + 申请权限）、404（返回/上一步）、500（重试/联系管理员 + TraceId）。
- 加载骨架、空态、错误重试、401 会话失效（redirect）、429 限流（剩余秒数 + 禁用重试）、离线提示 + Toast（成功/警告/错误）。
- 删除确认；权限按钮禁用 + 原因；键盘焦点态；XSS 清理示例（`<img onerror>` 被移除）。
- 图标按钮带 `aria-label`，对比度满足正文可读。

## 5. 落地映射（`web/src` 真实文件）

### 5.1 已有文件

| 设计稿区块 | 真实文件 | 说明 |
| --- | --- | --- |
| 登录卡片 | `views/_builtin/login/index.vue`、`modules/pwd-login.vue`、`code-login.vue`、`register.vue`、`reset-pwd.vue` | 已有密码/验证码/注册/找回；MFA 在 `pwd-login.vue` |
| 激活 | `views/_builtin/auth/activate.vue` | 链接 + 验证码激活 |
| 壳层 | `layouts/base-layout/index.vue`、`layouts/modules/global-header/index.vue`、`global-sider/index.vue`、`global-menu/*` | 顶栏/侧栏/菜单 |
| 多标签 | `layouts/modules/global-tab/index.vue`、`context-menu.vue` | chrome 标签、右键菜单、缓存 |
| 菜单搜索 | `layouts/modules/global-search/*`、`shared/menu-search.ts` | 拼音/首字母/路径匹配 |
| 主题配置 | `layouts/modules/theme-drawer/*`、`store/modules/theme/*`、`theme/settings.ts` | 布局/明暗/主色/页面功能 |
| 语言 | `layouts/modules/global-header` 的 `LangSwitch`、`shared/site-language.ts`、`locales/langs/*` | `Accept-Language` 与 `html lang/dir` |
| 铃铛 | `layouts/modules/global-header/components/notification-bell.vue` | 现状 `/Cube/Notice/Unread|Read|ReadAll`，60s 轮询 |
| 用户菜单 | `global-header/components/user-avatar.vue` | 个人中心/安全中心/退出 |
| AI 助手 | `layouts/modules/ai-assistant/index.vue`、`shared/ai-context.ts` | `/Cube/GetAiConfig`、`/Ai/AiChat` SSE、`run_js`、`fill_form` |
| 列表 | `views/dynamic/components/entity-list.vue`、`search-bar.vue`、`entity-chart-dialog.vue` | 搜索/表格/列设置/工具栏/导入导出/图表/树表 |
| 表单 | `views/dynamic/components/entity-form-dialog.vue`、`file-uploader.vue`、`rich-editor.vue`、`time-span-input.vue`、`area-select.vue`、`icon-picker.vue` | 全 ItemType、分组、校验、上传 |
| 表单页 | `views/dynamic/pages/form-page.vue`、`views/dynamic/index.vue` | `/Add|Edit|Detail|New` |
| 设置中心 | `views/dynamic/settings/settings-page.vue`、`settings-form.vue`、`use-settings.ts` | 9 项配置、meta 缓存、PUT 保存 |
| 工作台 | `views/workbench/index.vue`、`components/kpi-card.vue`、`monitor-chart.vue` | Dashboard/布局/部件 |
| 通知偏好 | 尚无页面 | 需新增 |
| 个人中心 | `views/profile/index.vue` | 头像/昵称/邮箱/手机/备注 |
| 安全中心 | `views/profile/security.vue` | 联系方式、改密、MFA、注销 |
| 用户详情 | `views/user/detail.vue` | 摘要 + 关联 Tab |
| 角色权限 | `views/dynamic/components/role-permission-picker.vue` | 菜单权限树 |
| 数据库/值集/部件 | `views/dynamic/pages/db-page.vue`、`lov-page.vue`、`lov-config-dialog.vue`、`widget-page.vue`、`server-info.vue` | 特殊页 |
| API 客户端 | `api/cube.ts` | `createCubeApi({ baseURL: '/api' })` |
| 主题 | `theme/settings.ts`、`theme/vars.ts`、`styles/scss/element-plus.scss` | 令牌与 Element Plus 映射 |

### 5.2 缺口落地建议

**B-04 租户切换**

- 在 `global-header/index.vue` 的 `sb-actions` 中新增租户下拉，数据取 `/Auth/Info` 的租户字段（与 `LoginConfig.enableTenant` 双开关）。
- `POST /Auth/SwitchTenant` 成功后清空菜单/权限缓存、重建动态路由、刷新业务数据；参考登录成功后的初始化链路。
- 无租户权限的账号不渲染入口；切换过程加全屏 loading 与失败回滚。

**C-07 Json/Zip 导入**

- `entity-list.vue` 的隐藏 `<input accept>` 改为 `.xls,.xlsx,.csv,.json,.zip`；提示文案走词表。
- 继续使用共享包 `api.page.importFile`；后端 `Import` 已支持自动识别时，前端只负责文件选择与结果展示。
- 验收必须包含：Json 单文件、Zip（含 Json/Csv）、Zip 内多实体、失败行明细下载。

**C-09 清空/备份/恢复**

- 仅 `import.meta.env.DEV` 且当前用户为系统管理员时渲染“清空表”等入口；生产构建直接不出现。
- 调用 `GET /api/{area}/{controller}/Develop?act=Backup|BackupAndExport|Restore|Clear`；`BackupAndExport` 走 blob 下载（保留 Authorization），`Restore` 需上传备份文件并二次确认。
- 清空表要求输入实体名确认；失败按统一信封提示；操作日志留痕。

**F-02 消息中心**

- 新增常量路由 `/notify`（登录可见），页面结构照本稿三栏；分类与列表字段来自 `/Notify/List`，详情 `/Notify/Detail`。
- 标记已读/全部已读/处理/删除分别调用 `/Notify/Read`、`ReadAll`、`Handle`、`Delete`；偏好 `/Notify/Preferences`、`SavePreferences`。
- 实时流：`POST /Notify/StreamTicket` 取一次性 ticket，再 `GET /Notify/Stream?ticket=&lastId=`；断线指数退避并降级 60s 轮询。令牌不得进 URL。
- 铃铛现状 `/Cube/Notice/*` 可保留为兼容层，但消息中心以 `/Notify/*` 为准，避免两套未读数口径。

**H-05 文件管理**

- 现状：Cube 只有 MVC `Admin/File` 控制器（`Index|Delete|Compress|Decompress|Download|Copy|Move`，受 `EnableFileManager` 门控），SPA 没有对应 JSON API。
- 建议补 `/api/Admin/File/*`（清单 H-05 约定）后新增页面；在此之前不要用 iframe 嵌 MVC 页面（登录态与主题不一致）。
- 安全：路径规范化、目录穿越校验、上传类型/大小限制、压缩覆盖确认；`EnableFileManager=false` 时菜单与页面同时隐藏。

**H-06 定时作业/部件/通知发送**

- 定时作业：优先复用通用实体页（`/Cube/CronJob` → `/api/Cube/CronJob`），补充“立即执行”按钮（`POST /api/Cube/CronJob/ExecuteNow`）与 Cron 语法提示；日志跳 `/Admin/Log?category=JobService&linkId=`。
- 工作台部件：已有 `widget-page.vue`（`/api/Cube/Widget`、`Enable`、`SaveGroupOrder`、`SaveGroupItemOrder`），只需在管理首页加磁贴。
- 通知发送：新增页面，接 `/api/Admin/NotificationSend/Send|Retry|Records|Templates|SaveTemplate|DeleteTemplate`；发送前确认接收范围，模板变量预览。

**其余已有能力**

- C-04 列设置、C-11 统计行、C-12 图表、D-05 附件、E-02 布局、H-02 权限树、H-03 用户角色、I-01 AI 均已实现，本稿只做视觉与状态补齐，不重复实现。

## 6. 迁移与风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| **Soybean 模板升级** | 当前基于 Soybean Admin 1.4.0，升级会替换 `layouts/modules/*` 与主题抽屉，设计稿里的顶栏/标签结构可能失效 | 自定义优先放 `overrideThemeSettings`、页面级组件与 `src/theme`；不要直接改模板内部；升级前截图对比壳层 |
| **Element Plus 2.13.6 → 2.14.9** | Select/Dialog/Tag 内部 DOM 与 token 变化，可能破坏深度选择器与静态样式 | 设计稿只作视觉参照；实现只用组件与 `--el-*` 变量；升级后跑暗色/表单/弹层回归 |
| **主色与皮肤定位不符** | 仓库主色是靛紫 `#646cff`，若产品按“绿色 Soybean”验收会不一致 | 明确以 `theme/settings.ts` 为唯一事实源；改色需产品确认并回归登录页渐变、图表、AI 浮球 |
| **UnoCSS 与设计稿 CSS 双轨** | 设计稿用结构化 CSS，落地若照抄会产生大量自定义样式 | 落地用 UnoCSS 语义类 + 少量组件样式；颜色只走令牌，不写死十六进制 |
| **File 管理缺 JSON API** | H-05 无法直接落地 | 先补 `/api/Admin/File/*` 或明确延后；不要用 MVC 页面 iframe 糊过去 |
| **通知双端点** | `/Cube/Notice/*` 与 `/Notify/*` 未读数可能不一致 | 以 `/Notify/*` 为消息中心主链路，铃铛做适配层；迁移期对比未读数 |
| **2K 预览方式** | 设计稿在 1440 视口选择 2560 时按真实 2560 渲染，需要横向滚动 | 仅设计稿预览行为；实现仍按响应式栅格，2560 视口实测无溢出 |
| **vtable 范围** | 若把 vtable 用于标准列表，会与列设置/选择/导出行为冲突 | 仅仪表盘/透视使用；实体列表保持 `el-table` |
| **E2E 覆盖缺口** | 新增页面若无 E2E，回归时容易漏权限与空态 | 为 B-04/C-07/C-09/F-02/H-05/H-06 增加：权限可见性、成功/失败、空/错误、危险确认 |

### 6.1 设计取舍记录

1. **2K 用真实宽度而不是缩放**：2560 视口下按 2560 渲染，栅格真实展开；1440 视口预览 2K 时横向滚动，避免缩放导致字号与图表失真。
2. **390 用两套机制**：工具栏切 390 时给 `html[data-width="phone"]`，桌面视口也能看到手机布局；真实 ≤992 视口用媒体查询，两者规则保持一致。
3. **主色不改成绿色**：直接读仓库 `themeColor`，避免设计稿与实现两张皮；主色变更作为单独产品决策。
4. **列表不做 vtable**：标准实体列表的列设置、选择、批量、导出已有实现，换表格收益低、风险高。
5. **文件管理只给设计不造接口**：现有 Cube 是 MVC Action，SPA 端点为清单约定；在接口补齐前不虚构 JSON 路径细节。
6. **通知以 `/Notify/*` 为准**：功能清单 F-01/F-02 明确该组端点；现状 `/Cube/Notice/*` 标注为兼容实现。
7. **工具条在小屏随文档滚动**：桌面固定顶部；≤992px 改为 `position: static`，避免固定条遮挡标题或内容，仍保留全部切屏/明暗/宽度按钮。

## 7. 验收清单

### 7.1 设计稿结构

- [x] `<section>` 开始/结束各 10 个，`#screen-login|shell|list|form|workbench|notify|account|usernav|admin|status` 齐全。
- [x] `.spec-bar` 10 个，每屏含功能编号、标题、用途、等级标签。
- [x] 页面 id 无重复；无 `lorem`、`TODO`、`{{}}` 占位。
- [x] 单文件 `lang="zh-CN"`、meta description、标题“Soybean 皮肤设计稿 - 魔方”。
- [x] 顶部工具条：10 屏 + 明暗 + 1440/2560/390；切屏同步 `location.hash`，刷新按 hash/本地状态恢复。
- [x] `:root` 令牌逐项注释；`html.dark` 暗色覆盖。
- [x] 真实中文数据与内联 SVG 头像；无外链图片。
- [x] HTML 注释按 `[编号]` 标注实现映射与现有端点；危险操作均有二次确认样式。
- [x] 图标按钮带 `aria-label`，`:focus-visible` 可见。

### 7.2 渲染与响应式（本次实测）

- [x] 1440 视口：十屏 `document.scrollWidth - clientWidth = 0`，无横向溢出。
- [x] 390 视口：单列、表格内部横滚、工具栏换行、侧栏抽屉可开/关，无页面溢出。
- [x] 2560 视口：舞台 2560、KPI 4 列、工作台 12 栅格、无溢出。
- [x] ECharts：工作台 2 个 canvas、列表 1 个 canvas；无控制台错误、无请求失败。
- [x] 折叠/展开侧栏、手机抽屉、主题按钮定位均实测可用。
- [x] 暗色下卡片、表格、表单、弹层、图表颜色跟随令牌。
- [x] 相对链接仅指向同目录设计稿与上级文档，均可解析。

### 7.3 功能覆盖

- [x] A-01 ~ A-08、B-01 ~ B-10、C-01 ~ C-13、D-01 ~ D-06、E-01 ~ E-03、F-01 ~ F-04、G-01 ~ G-03、H-01 ~ H-07、I-01、J-01 ~ J-05 在十屏中有对应结构或状态。
- [x] 6 项缺口（B-04/C-09/C-07/F-02/H-05/H-06）均有独立区块与注释。
- [x] 布尔、枚举、Map、日期、数值、金额、百分比、时长、图片、文件、大文本、Json、Markdown、HTML、颜色、图标、地区、LOV 均有示例。
- [x] 权限位（0x01~0x20）在按钮旁或注释中标注。
- [x] 加载/空/错误/401/403/429/离线/SSE 降级均有状态页或区块。

### 7.4 落地验收（实现阶段）

- [ ] B-04：切换租户后菜单/权限/数据全部刷新，失败可回滚，无权限账号不显示入口。
- [ ] C-07：Json 与 Zip 导入有单测/E2E，失败行可下载。
- [ ] C-09：仅开发模式 + 管理员可见；备份导出携带 Authorization；清空需输入表名。
- [ ] F-02：消息中心分页/筛选/处理/删除/偏好通过；SSE 断开自动降级轮询。
- [ ] H-05：`EnableFileManager` 关闭时菜单/页面/接口三层都不可用；路径穿越测试通过。
- [ ] H-06：定时作业“立即执行”与日志跳转通过；通知发送有权限与模板校验。
- [ ] 暗色与 2.14.9 升级回归：表单、下拉、弹窗、标签、图表。
- [ ] `pnpm typecheck`、`pnpm test:unit`、`pnpm build`、`dotnet build`、相关 E2E 全绿。

---

## 8. v1.1 增补：用户导航（UserNav）与账户细节（2026-12-20）

### 8.1 定位与入口

最新 Vue 皮肤增加了路径级用户导航；Soybean 已有 `UserDetailPage` 与页内关联 Tabs，能在同一页看到基本资料、关联列表和各维度计数。本次**不替换 Tabs**，而是在 44px 多标签栏与主内容之间增加一条路径级导航：

- **UserNav 负责跨页面切换并保持同一个用户上下文**：本人账户在资料 / 账号安全 / 我的租户之间切换；系统管理员在资料详情、关联账号、令牌、OAuth 日志、操作日志、通知记录之间切换。
- **页内 Tabs 负责当前详情页的二级内容视图**：保留基本信息、关联账号、令牌、OAuth 日志、操作日志、通知记录、在线会话、计数与 `?tab=` 状态；两套导航不合并、不同步互写，以免切换逻辑互相覆盖。
- 入口在 `global-content` 的滚动区内、`RouterView` 之前；左右与页面内容对齐 16px，上间距 12px，**不做 sticky**，随页面滚走，避免遮挡表格与表单。只在用户/账户相关路径渲染；普通列表、工作台等无关页面不出现。

### 8.2 两种上下文与链接

| 上下文 | 显示条件 | 导航项（按顺序） | 链接 |
| --- | --- | --- | --- |
| A. 本人账户 | 路由为 `/profile`、`/profile/security`、`/profile/tenants` | 资料 / 账号安全 / 我的租户 | `/profile`、`/profile/security`、`/profile/tenants` |
| B. 系统管理员查看用户 | `isSystemAdmin === true`，且解析出正整数目标 id | 资料详情 / 关联账号 / 令牌 / OAuth 日志 / 操作日志 / 通知记录 | 见下 |

管理员上下文链接（保持路径与查询参数在刷新后仍可用）：

| 导航项 | 地址 |
| --- | --- |
| 资料详情 | `/Admin/User/Detail/{id}`（沿用现有 `/Detail/:id` 详情页；同时兼容 `/Admin/User/Detail?Id={id}` 形态） |
| 关联账号 | `/Admin/UserConnect?userId={id}` |
| 令牌 | `/Admin/UserToken?userId={id}` |
| OAuth 日志 | `/Admin/OAuthLog?userId={id}` |
| 操作日志 | `/Admin/Log?userId={id}` |
| 通知记录 | `/Admin/NotificationRecord?userId={id}&channel=InApp` |

- 目标 id 来源优先级：路由参数 → `userId` → `Id`/`id`（仅 Detail / Edit 这类用户主对象页）；只接受安全范围内的十进制正整数，拒绝 `0`、负数、小数、科学计数法、十六进制与夹带字符。无目标不显示。
- 激活项按路径判定：`/Admin/User/Detail/*` 与 `/Admin/User/Edit` 都激活“资料详情”；其它页面激活对应项。页面 URL 中必须保留当前用户上下文（`userId` 或路径参数）。
- 权限和隐私：非系统管理员不能用 `?userId=` 生成指向**他人**的上下文；非管理员查看本人关联页时只允许本人 id。没有 `isSystemAdmin` 字段时按无权限处理。摘要请求只用于显示目标姓名，失败（404 / 403 / 网络错误）退回“用户 #id”，不阻塞页面导航，不显示邮箱、手机号等敏感字段，也不写入 localStorage。
- 为支持从导航进入列表页时保留目标，`/Admin/UserConnect?userId=` 等列表页把 URL 中的标量查询参数作为初始过滤条件提交，刷新后仍生效；重置搜索时仍保留上下文过滤。

### 8.3 尺寸、层级与主题令牌

| 元素 | 规则 | 令牌 / 尺寸 | 验收点 |
| --- | --- | --- | --- |
| 条形容器 | 与页面内容同宽的单行条；细边框、无阴影、不抢页面标题层级 | `--bg-card` 底，`--border-light` 1px 边，`--radius` 8px；内边距 8px 10px；桌面高 56px | 桌面单行；与标签栏 12px、与页面标题 12–16px，不粘连 |
| 上下文摘要 | 左侧图标 / 头像 + 眉题 + 标题 +（管理员）账号与角色 + 编号胶囊；右侧 1px 分隔 | 图标底色 `--el-color-primary-light-9`、前景 `--brand`；摘要块定宽 180px；`--border-light` 分隔 | 长名字省略且不换行；加载不改变条高；返回用户列表按钮 32px 可点区域 |
| 导航项 | 40px 高、左右 12px 内边距、7px 圆角、项间距 2px；正文 13px / 500；激活 600 | 正文 `--text-2`；悬停 `--bg-muted` + `--text-1`；激活 `--el-color-primary-light-9` + `--brand` | 点击区 ≥ 40px；Tab 顺序 = 视觉顺序；`aria-current="page"` 只在当前项 |
| 激活指示 | 2px 底部主色条（左右各缩进 12px）+ 图标、文字同时变色 | `--brand`；不使用只用颜色区分的状态 | 色弱 / 高对比模式仍可辨 |
| 聚焦 | `:focus-visible` 2px 主色外环、offset 1px；悬停不位移、不缩放 | `--brand` | 键盘焦点不被裁切；深浅色都清晰 |
| 溢出 | 容器内横向滚动；隐藏滚动条；有更多内容的一侧出现 24px 渐隐 | `overflow-x: auto`；`scroll-snap-type: x proximity`；`--bg-card` → 透明 | 390px 下无页面级横向溢出；滚到端部对应渐隐消失；触摸 / Shift+滚轮 / 键盘可用 |
| 加载 | 显示“用户 #id”与 96px 占位条；摘要回来替换显示名 | `--bg-muted` / `--el-color-primary-light-9` 骨架 | 条高不跳、导航立即可点 |
| 移动端 ≤760px | 管理员摘要行占满一行、六项换行横滚；本人账户隐藏“当前账户”标签行 | 仍为 8px 圆角与 40px 点击目标；无页面横溢 | 390 × 844 与 320px 下可用 |
| 无障碍 / RTL | `nav[aria-label="用户导航"]`、`role="list"/"listitem"`、返回与加载 `aria-label` / `aria-busy`；用逻辑属性 | `margin-inline` / `padding-inline` / `border-inline-end` | `dir="rtl"` 无需改 DOM；Enter 触发 RouterLink |

颜色只来自 Element Plus 语义令牌与本皮肤已有的 `--brand` / `--bg-*` / `--text-*` / `--border-*`，不新增私有色值体系；深色模式自动跟随 `html.dark` 令牌。

### 8.4 状态与边界（必须逐项实现）

1. **悬停 / 聚焦**：只改背景与文字；`:focus-visible` 2px 主色外环，不缩放、不上浮。
2. **激活**：主色浅底 + 底部 2px 指示 + 图标与文字同色，不只靠颜色。
3. **加载**：先显示“用户 #id”，摘要回来后替换；不阻塞导航，不改变条高。
4. **目标不存在 / 无权限**：摘要失败回退“用户 #id”；非法 id、非管理员指向他人、无关页面不渲染导航。
5. **长用户名 / 长角色**：摘要块 180px 定宽省略，`title` 放全名；不换行、不缩字号。
6. **横向溢出**：桌面 1440 与手机 390 都按容器内横滚处理，出现右/左渐隐；页面本身不得横向溢出。
7. **移动端**：管理员上下文两行（摘要 + 导航）；本人账户只留三项导航；点击目标仍 ≥ 40px。
8. **键盘与 ARIA**：Tab / Shift+Tab 逐项聚焦，Enter 跳转；`aria-current` 只有一项；返回按钮与加载态有可读名称。
9. **RTL**：使用逻辑属性，不写死 left / right。

### 8.5 保留 / 改进 / 新增

- **保留**：Soybean 的 56px 顶栏 / 44px 多标签 / 220/64 侧栏、8px 卡片圆角、1px 细边框、靛紫主色 `#646cff`、13–14px 正文与 40px 操作密度；`UserDetailPage` 的摘要、统计、基本资料、关联 Tabs、在线会话与角色分配；`/profile` 的资料编辑、账号信息、第三方绑定；`/profile/security` 的验证、改密、MFA 与注销。
- **改进**：账户页增加路径级导航，把“资料 / 安全 / 租户”从零散按钮提升为稳定的三段入口；导航用主色浅底 + 底边指示取代纯文字链接；补足 40px 点击区、`:focus-visible`、横向溢出渐隐、加载占位与目标摘要失败回退；页头到内容间距统一为 12–16px。
- **新增**：UserNav 的本人 / 管理员双上下文模型（纯函数）与组件；`/profile/tenants` 页面与路由；用户菜单的“我的租户”入口；`/profile` 的“我的租户”摘要卡；安全中心的新密码强度提示；列表页 URL 查询作为初始过滤；`page.userNav.*` / `page.tenants.*` 中英词条；专用单测与 E2E。

### 8.6 账户 / 用户细节对齐最新 Vue

| 页面 | 本次补齐 / 对齐 | 不适用或延后 |
| --- | --- | --- |
| `/profile` | 保留头像、昵称、性别、生日、邮箱、手机、备注、账号信息、第三方绑定；`enableTenant` 时显示“我的租户”摘要卡（当前租户 + 租户标签 + 查看全部）；保留已有校验与头像上传 | Vue 的“导出个人数据”接口在本皮肤后端未确认，不新增虚构接口 |
| `/profile/security` | 保留联系方式验证、改密、MFA、注销；新增新密码强度条与规则提示；MFA 可用性仍按 `LoginConfig.security.mfaAvailable` | 设备 / 会话撤销、安全评分依赖新接口，暂不新增 |
| `/profile/tenants` | 新增常量路由页；`GET /Auth/Tenants` 读取本人成员关系，表格展示租户名 / 编码 / 租户内角色 / 状态 / 加入时间 / 操作；切换走 `POST /Auth/SwitchTenant`，成功后整页刷新重建菜单与权限；系统管理员显示“系统管理”入口；空态、加载、失败提示齐全 | 不展示其他成员信息，不持久化任何租户数据 |
| `/Admin/User/Detail/:id` | 保留 UserDetailPage 与全部页内关联 Tabs、计数、角色分配；在顶部接入 UserNav；补充缺少编号 / 不存在 / 加载失败三种错误态；兼容 `/Admin/User/Detail?Id={id}` | 不重做 Vue 的整页新版详情视觉 |
| 顶栏用户菜单 | 保留个人资料、安全中心、工作台、退出；`enableTenant` 时补“我的租户”入口，与 UserNav 的显示条件一致 | — |
| 用户关联列表页 | `/Admin/UserConnect`、`/Admin/UserToken`、`/Admin/OAuthLog`、`/Admin/Log`、`/Admin/NotificationRecord` 接受 `userId`（通知记录另带 `channel=InApp`）作为初始过滤，刷新仍有效 | 不改变普通列表的查询、列设置与导出行为 |

### 8.7 设计稿核验（2026-12-20 实测）

- 设计稿为**离线单文件**：Element Plus 2.14.9 CSS、FontAwesome 6.7.2（woff2 以 data URI 内嵌）、ECharts 6.1.0 全部内联；`<script src>`、`<link href="http...">`、`url(http...)` 均为 0。
- 本机 Playwright / Chromium 以 `file://` 打开并拦截全部外部请求：0 个外部请求、0 个 console error、0 个 pageerror。
- 评审工具条 10 屏逐屏切换正常；1440 × 960 与 390 × 844 下 `document.scrollWidth - clientWidth` 均为 0；工作台图表的 2 个 canvas 正常渲染；工具条换行后自动把实际高度写入 `--demo-toolbar-h`，不遮挡舞台。
- 新增“用户导航”屏覆盖本人账户、管理员查看用户、加载 / 失败 / 无权限 / 长名字 / 溢出 / 移动端状态与令牌规则；`/profile` 屏顶部同步画入 UserNav。
- 临时截图与验证脚本仅放系统临时目录，不入库。

### 8.8 验收点（实现阶段逐条核对）

- [ ] 本人从资料切到安全中心再切到我的租户（开启多租户时）三项激活态正确；未开启时只显示两项，已在租户页时第三项不消失。
- [ ] 管理员从用户列表进入详情后，UserNav 显示用户摘要与六项；依次切到关联账号、令牌、OAuth 日志、操作日志、通知记录，URL 中目标 id 保持、页面加载正常、刷新仍可用。
- [ ] 非管理员用 `?userId=` 指向他人时导航不出现、不请求摘要；非法 id 不出现；无关页面不出现。
- [ ] 手机 390px 下导航在容器内横滚、页面无横向溢出；Tab 可逐项聚焦并用 Enter 跳转；`aria-current` 唯一。
- [ ] 用户摘要加载失败只回退“用户 #id”，不出现敏感字段、不落 localStorage、不阻塞页面。
- [ ] 单元测试覆盖 id 解析、账户 / 管理员 / 非管理员分支、`enableTenant` 开关、激活态、查询保留与隐藏条件；E2E 覆盖上述真实用户中心路径。

---

**交付边界**：本次只新增 `Doc/UI设计/设计稿/Soybean/Soybean-设计稿.html` 与本文两个文件；未修改 `web/src`、未运行构建、未提交 git。设计稿中的接口均为仓库或《皮肤功能清单》已有端点；H-05 的 SPA JSON API 尚未落地，已在第 5、6 节明确标注。
