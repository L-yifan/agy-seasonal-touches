<div align="center">

<img src="assets/logo.svg" width="84" height="84" alt="AGY Seasonal Touches Logo" />

# AGY Seasonal Touches（四季彩蛋）

**为 Google Antigravity 输入框打造的四季 Canvas 2D 彩蛋套件 · 4 季 × 3 套 = 12 套精雕预设**

纯原生 Canvas 2D · 零第三方依赖 · 双色主题自适应 · 官方冬雪自动避让 · 支持 Antigravity 插件形态与后台静默守护

</div>

---

## ✨ 特性亮点

- **1:1 对齐官方冬雪双层架构**：
  - **角落底层（Corner Underlay）**：贴合输入框右上角与左下角圆角，随输入字数 `0 → 24` 平滑收退，清空后优雅复原；
  - **顶层氛围（Top Overlay）**：精准咬合输入框顶边（零悬空、零侵入输入内容），常驻陪伴，随打字产生离散轻扰动，按发送触发清场爆发。
- **官方同款极简交互**：
  - 鼠标移至输入框**上沿特效区**时，右上角柔和浮现与官方风格统一的 **28×28 毛玻璃圆形星芒按钮**（平时在输入框内打字完全隐身不打扰）；
  - 点击展开齐整的 **4×3 无框毛玻璃切换面板**，支持「按月自动」「关闭」及 12 套预设零闪烁切换；右键输入框上沿同样可唤出。
- **零侵入、无痕可逆**：不修改任何 Antigravity 安装目录文件，支持与 `obsidian-prism` 等第三方美化插件和平共存，可随时一键卸载恢复原状。

---

## 🌸 12 套精选预设（4 季 × 3 套）

| 季节 | 预设名 | ID | 视觉与交互亮点 |
| :--- | :--- | :--- | :--- |
| **春** | 樱花落英 | `spring-sakura` | 粉白花瓣滑翔着陆 + 角落樱枝花苞，打字旋起樱吹雪 |
| **春** | 春雨露珠 | `spring-rain` | 渐变羽化柔雨丝 + 一维浅水波纹积水、垂挂水珠 + 角落玻璃折射挂水 |
| **春** | 蒲公英絮 | `spring-dandelion` | 轻盈绒絮缓冲停驻 + 角落柔焦绒球，打字顺风逐朵起飞 |
| **夏** | 盛夏星空 | `summer-meteor` | 恒星色温四芒衍射星辉 + 打字微闪 + 流星掠过顶边星辉映光 |
| **夏** | 夏日潮汐 | `summer-tide` | 暖金细沙与双层涌退潮汐，打字退潮湿沙收干 |
| **夏** | 夏夜萤火 | `summer-firefly` | 丛生草簇、萤火流光游丝映叶（浅色模式自动切换为树荫日光斑） |
| **秋** | 红枫落叶 | `autumn-maple` | 琥珀枫叶滑行贴边 + 角落极简细线浮雕枫叶，打字侧滑翻落 |
| **秋** | 银杏金雨 | `autumn-ginkgo` | 金黄扇叶旋落贴边 + 角落叠层银杏柔焦剪影 |
| **秋** | 秋夜天灯 | `autumn-lantern` | 柔弧宣纸孔明灯摇曳升空 + 放飞顶边暖光映照 + 角落秋夜新月 |
| **冬** | 冬日初雪 | `winter-snow` | 高保真复刻官方分形霜花与动态积雪脊（检测到官方雪花时自动避让） |
| **冬** | 跨年烟火 | `winter-fireworks` | 琥珀金 / 冰川青蓝 / 暮色玫瑰紫发丝垂落微烟花 + 顶边局部映光 |
| **冬** | 檐下灯串 | `winter-lights` | 微风悬链线香槟金玻璃灯珠 + 柔光自动巡游 + 冬夜微尘 |

---

## 🚀 快速使用

### 方式一：离线预览 12 套效果（无需任何环境）
直接用浏览器打开仓库根目录的 `preview.html`，即可在 1:1 仿真输入框中自由切换 12 套预设、深/浅主题并测试打字与发送爆发效果。

### 方式二：作为 Antigravity 插件安装（推荐，开箱即用 · 零命令无感生效）
1. 将本仓库克隆或下载到 Antigravity 的全局插件目录：
   - **Windows**: `%USERPROFILE%\.gemini\config\plugins\agy-seasonal-touches`
   - **macOS / Linux**: `~/.gemini/config/plugins/agy-seasonal-touches`
2. 重启或在 Antigravity 插件管理器中启用 `agy-seasonal-touches`。内置零依赖 MCP 守护服务（`mcp_config.json` -> `mcp-server.js`）会随 Antigravity 自动启动并静默挂载四季彩蛋，关闭或禁用插件时自动退出，**全程无需打开终端敲任何命令**。
3. 平时直接将鼠标移到输入框顶边上方点击星芒按钮切换，也可以直接在聊天里对 Agent 说 **「把四季彩蛋切到跨年烟火」**。

### 方式三：命令行直接运行（Node.js 22+，零依赖）
```bash
# 1. 启动后台静默守护（推荐：重启 Antigravity 或新开窗口自动生效）
node inject.js --daemon

# 2. 启动并直接指定预设
node inject.js --daemon --preset=winter-fireworks

# 3. 单次注入（不留后台进程）
node inject.js

# 4. 查看后台守护状态
node inject.js --status

# 5. 一键停止守护并无痕卸载（同时恢复官方冬雪显示）
node remove.js
```

> **关于远程调试端口**：本工具通过 CDP 自动发现 Antigravity 的 `DevToolsActivePort`（支持 Windows / macOS / Linux）。如果你尚未开启调试端口，可在使用 `--remote-debugging-port=9222` 参数启动 Antigravity 后运行上述命令，或通过 `node inject.js --port=9222` 手动指定端口。

---

## 📁 目录结构

```text
agy-seasonal-touches/
├── plugin.json                        # Antigravity 插件清单
├── mcp_config.json                    # 插件自动托管的 MCP 守护配置
├── mcp-server.js                      # 零依赖 MCP Server + 无感自动守护
├── assets/logo.svg                    # 插件图标
├── skills/seasonal-touches/SKILL.md   # 内置 Agent Skill 与设计规范
├── src/
│   ├── seasonal-engine.js             # 12 套纯原生 Canvas 2D 渲染引擎
│   └── agy-adapter.js                 # DOM 挂载、官方冬雪避让、悬浮按钮与 4×3 面板
├── preview.html                       # 1:1 离线交互预览工作台
├── inject.js                          # 零依赖 CDP 注入器与独立 CLI 守护
├── remove.js                          # 一键停止守护与无痕卸载器
├── package.json
└── LICENSE                            # MIT
```

## 📄 开源协议

[MIT License](./LICENSE) — 本项目为独立开源社区作品，与 Google LLC 无官方关联。
