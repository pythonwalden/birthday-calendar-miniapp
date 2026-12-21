<div align="center">
<img src="assets/banner.png" width="100%" alt="生日邮局横幅：钴蓝色底上写着「生日邮局」，右侧是一页写着 12 月的生日月历与一张生日邮票">

# 生日邮局 · Birthday Post

**把重要的日子认真记下来，让每一句生日祝福都不迟到。**

[![Taro](https://img.shields.io/badge/Taro-4-2257d5?style=flat-square)](https://docs.taro.zone/)
[![React](https://img.shields.io/badge/React-18-2257d5?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-2257d5?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![CloudBase](https://img.shields.io/badge/CloudBase-微信云开发-29a88d?style=flat-square)](https://cloud.tencent.com/product/tcb)
[![Tests](https://img.shields.io/badge/tests-86%20%2B%20134%20passed-ff6b54?style=flat-square)](#测试与验证)
[![License](https://img.shields.io/badge/license-MIT-ffcf5a?style=flat-square)](LICENSE)

[为什么做它](#为什么是生日邮局) · [它能做什么](#它能做什么) · [快速开始](#快速开始) · [架构](#它是怎么工作的) · [诚实的边界](#诚实的边界)

</div>

---

<img src="assets/ui-preview.png" width="100%" alt="生日邮局界面示意：左侧是 12 月生日月历与当天寿星，中间是一封好友申请来信，右侧是我的生日与好友审批入口">

<sub>**界面示意图 · 重绘（非真机截图）**。根据当前 Taro 页面的真实文案、月历与配色重新绘制，用于说明信息结构和视觉方向；真实页面以微信小程序构建后的界面为准。图中「小满」等名字为合成示例。</sub>

## 为什么是生日邮局

朋友随口说的「我下个月生日」，很容易就被忙碌冲淡。尤其是农历生日：每年对应的阳历日期都不一样，闰月出生的人还可能要等好几年。靠记忆记不住，记在备忘录里又只顾得到自己。

**生日邮局**把这些小事放回一张月历：

- 填一次生日：公历、农历、闰月、2 月 29 日都能记；
- 打开月历：看清这个月谁过生日，点开某一天看寿星；
- 交换生日要双方同意：扫描好友码发送申请，对方接受后，彼此才会出现在对方的月历里；
- 给朋友一个只有自己看得到的备注，不让通讯录里的 «同学 A» 扫了兴。

它不卖会员，也不要求手机号。微信身份是唯一的登录方式。

> 这个项目本身**没有调用大模型**。它是一道偏前端、偏数据一致性的小题目：农历边界、好友审批、隐私边界和可测试性，才是它值得被开源的部分。

## 它能做什么

### 一本记得住闰月的生日月历

| 你写下的 | 它替你记住的 |
|---|---|
| 公历生日，如 1993-08-15 | 每年同一天；2 月 29 日会单独处理 |
| 农历生日，如腊月三十 | 依据 `lunar-javascript` 换算每年对应的阳历日期 |
| 闰月出生 | 平年按对应平月过，或只在闰月年过——由你选择 |
| 普通月生日 | 自动换算为今年对应的阳历日期，而不是固定日期 |

月历默认从周一开始排，支持前后翻月。有生日的日期会带标记；点开某一天，下方显示当天寿星；页面还有「本月寿星」摘要。无论当前月份是什么，你自己的生日始终可见。

### 扫码申请，同意后才是好友

```
好友码 ──扫描──▶ 好友申请 ──▶ 对方在「好友」页查看
                                  │
                        同意 ◀────┴────▶ 拒绝
                         │               │
                 双向好友关系       不建立关系、不展示生日
                 （双方月历互见）
```

- 每个人可以生成自己的**好友码**，保存到相册后发给朋友；
- 扫码只会打开申请入口，**不会自动加为好友**；申请人可以主动发送一条好友申请；
- 对方在「好友」页看到申请人的昵称、头像和脱敏身份提示，然后**同意**或**婉拒**；
- 只有接受后才会建立双向关系，双方的月历才开始显示彼此；
- 重复申请、重复同意不会产生重复好友关系；被拒绝后可以重新扫码申请；
- 已建立的关系不会因为一方删掉生日就泄露其它资料。

### 只给这段关系看的备注

给好友设置一个最多 20 个字的备注，例如「北哥」。备注只属于**你这一侧的好友关系**：

- 只有你能看到，对方看不到你的备注；
- 月历和好友列表都会优先显示你的备注；
- 清空备注就回到对方自己设置的名字；
- 旧的关系数据没有 `remark` 字段时按空字符串处理，无需迁移。

### 一些不打扰的细节

- **微信静默登录**：用 openid 认人，不要求填手机号；
- **只有好友能看到生日**：月历是你自己 + 已接受好友的交集；
- **好友待审批提示**：好友页顶部会显示有多少条等待处理；
- **可删除、可修改**：生日和好友关系都有明确的删除/修改入口；
- **旧路径兼容**：历史扫码入口和旧版好友关系仍可进入，不会白屏。

## 快速开始

### 只想跑前端测试和构建

```powershell
git clone https://github.com/pythonwalden/birthday-calendar-miniapp.git
cd birthday-calendar-miniapp
npm install

npm test                       # 前端 Jest
npx tsc --noEmit               # 应用类型检查
npx tsc --noEmit -p tsconfig.test.json
npm run build:weapp            # Taro 4 构建微信小程序产物到 dist/
```

本次开源快照在 Windows + Node 22 上验证：前端 Jest **17 suites / 86 tests 通过**，云函数 Jest **16 suites / 134 tests 通过**，两份 TypeScript 检查通过，`npm run build:weapp` 通过（构建产物 33 个文件，约 385 KB，未入库）。

云函数是独立的 npm 工程：

```powershell
cd cloud/functions/api
npm install
npm test                       # 16 suites / 134 tests
```

### 配置自己的云开发环境

仓库里只放占位符，不放真实小程序 AppID 或云环境 ID。

1. 在 [微信公众平台](https://mp.weixin.qq.com/) 注册并取得自己的小程序 AppID，把 `project.config.json` 里的 `"appid": "touristappid"` 改成你的 AppID。
2. 开通腾讯云开发 CloudBase，得到环境 ID；把 `src/config.ts` 里的 `'your-env-id'` 改成它。
3. 如需命令行部署，把 `cloudbaserc.example.json` 复制为 `cloudbaserc.json`（已被 `.gitignore` 忽略），把 `envId` 改成你的环境 ID。
4. 在 CloudBase 控制台创建 4 个集合：`users`、`birthdays`、`friendRelations`、`friendRequests`。建议为 `users.openid`、`birthdays.ownerOpenid + userOpenid`、`friendRelations.userOpenid + friendOpenid` 建唯一索引；创建前先检查旧数据有无重复。
5. 用微信开发者工具导入仓库（构建后的 `dist/` 即小程序根目录），上传并部署云函数 `api`。示例配置：入口 `index.main`、Event 型、Node.js 20.19、10 秒超时、256 MB 内存、云端安装依赖。
6. 在小程序后台配置**用户隐私保护指引**，并完成备案。若用到了相册保存能力，在小程序声明「添加到相册」相关用途。

> 不同时间的 Taro / CloudBase 平台入口可能调整。`cloudbaserc.example.json` 给出的是常用配置形状，不是已验证的线上部署。真实上线前，请在微信开发者工具里用两个微信号走一遍：扫码 → 发送申请 → 同意 → 双方月历互见 → 设置备注 → 清空备注。

## 它是怎么工作的

```mermaid
flowchart LR
  subgraph W["微信小程序 · Taro 4 + React + TypeScript"]
    C["月历 / 寿星"]
    B["生日表单"]
    F["好友 · 好友申请"]
    Q["好友码"]
    M["我的生日"]
  end
  API["云函数 api<br/>router + handlers"]
  DB[("CloudBase 数据库<br/>users · birthdays<br/>friendRelations · friendRequests")]
  ST["CloudBase 存储<br/>好友码图片"]
  L["lunar-javascript<br/>农历 / 闰月换算"]

  W -->|"wx.cloud.callFunction"| API
  API --> DB
  API --> ST
  API --> L
  API -->|"wxacode.getUnlimited"| WX["微信开放接口"]
```

### 仓库地图

```text
birthday-calendar-miniapp/
├── src/
│   ├── app.ts / app.config.ts      # 入口、页面路由与全局样式
│   ├── pages/
│   │   ├── calendar/               # 月历、寿星、月份切换
│   │   ├── birthday-form/          # 填写 / 修改生日
│   │   ├── friends/                # 好友、申请、备注
│   │   ├── qrcode/                 # 好友码生成 / 保存
│   │   ├── mine/                   # 我的生日
│   │   └── index/                  # 旧扫码入口兼容页
│   ├── services/api.ts             # 云函数调用封装
│   ├── utils/                      # 生日 / 农历 / 日历 / 场景 / 展示工具
│   └── components/AppTopbar.tsx
├── cloud/functions/api/
│   ├── index.js / router.js        # 云函数入口与动作分发
│   ├── handlers/                   # 每个业务动作一个处理器
│   ├── lunar.js / date.js          # 服务端日期与农历口径
│   ├── qrcode-avatar.js            # 小程序码生成与头像合成
│   └── test/                       # 云函数 Jest 测试与假数据库
├── assets/                         # README 横幅与界面示意（非真机截图）
├── cloudbaserc.example.json
└── project.config.json / package.json
```

### 数据与接口

| 集合 | 用途 |
|---|---|
| `users` | openid 对应的用户资料与邀请来源 |
| `birthdays` | 每个人的生日（阳历日期，或农历月日 / 闰月偏好） |
| `friendRelations` | 已接受的双向好友关系与单侧备注 |
| `friendRequests` | 好友申请：申请人、接收人、`pending / accepted / rejected` |

云函数 `api` 通过 `runtime-handlers.js` 暴露一组动作：`init`、`submitBirthday`、`getMyBirthday`、`deleteBirthday`、`getCalendar`、`getQrcode`、`createFriendRequest`、`respondFriendRequest`、`getFriendRequests`、`getFriendInviteProfile`、`getFriends`、`deleteFriend`、`updateFriendRemark` 等。旧 `addFriend` 路径会被明确引导更新客户端，不能绕过审批直接建立好友关系。

**隐私边界**：

- 月历查询只取「自己 + 已接受好友」的生日，不接受任意 openid 作为查询参数；
- 好友申请列表不返回申请人的生日、手机号或完整 openid；
- 备注只存在当前用户自己的 `friendRelations` 行里，不泄漏给被备注的一方；
- 云函数日志不记录姓名、生日、手机号或完整 openid。

## 测试与验证

| 验证 | 结果 |
|---|---|
| 前端 Jest | **86 passed**（17 suites） |
| 云函数 Jest | **134 passed**（16 suites） |
| TypeScript | `tsc --noEmit` 与测试配置检查均通过 |
| Taro 构建 | `npm run build:weapp` 通过，33 个文件 / 约 385 KB |
| 云开发 | 未包含在本次开源验证中：本仓库不含真实 AppID / envId，上线前需要你按上面的步骤接入并做双账号真机验收 |

在开源时顺手修了一处过时的测试：`src/pages/calendar/index.test.ts` 原来依赖「当前日期」去匹配写死的 2026 年节日 fixture，换个日期就会失败；现在显式把日期钩子固定到 2026 年 10 月，再渲染断言。产品代码没有为此改变。

想自己复跑：

```powershell
npm test -- --runInBand
npx tsc --noEmit
npx tsc --noEmit -p tsconfig.test.json
npm run build:weapp
cd cloud/functions/api
npm test -- --runInBand
```

## 诚实的边界

- **它不是「AI 生日助手」**：没有调用模型、没有自动写祝福、没有推送或短信提醒。名字里的「邮局」是设计比喻，不是真实寄送服务。
- **当前没有在线 demo**：它需要你的小程序 AppID 和 CloudBase 环境；本仓库是经脱敏的源码快照，直接导入不能连上一个公共云环境。
- **不是官方微信 / Taro 项目**，也不包含任何真实用户数据。
- **上线前必须验收**：尤其是农历闰月、腊月三十缺失年份、2 月 29 日、旧关系数据、好友删除/重新申请这些边界。
- **上线还需要**：小程序备案、隐私保护指引、相册权限文案和两项云端配置。开发和构建通过 ≠ 微信审核通过。

## 开发方式

这是一个 **AI 辅助开发**的项目：需求拆解、方案讨论、代码实现与测试编写都有 AI 编程助手参与，维护者负责选择方向、判断体验和处理边界。

「AI 辅助」不等于「自动可靠」：真正决定它能被使用的是可复现的测试、可见的隐私边界，以及敢于在 README 里写清楚「没做什么」。本项目使用 MIT 许可证；欢迎提 issue 或 PR，把下一个生日记得更可靠一点。

---

<div align="center">
<sub>写给每一个不想忘记朋友生日的人 · <a href="LICENSE">MIT</a></sub>
</div>
