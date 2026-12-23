<p align="center">
  <img src="./assets/readme/hero.svg" width="100%"
       alt="AGY Seasonal Touches — Four-season procedural Canvas 2D composer effects for Google Antigravity">
</p>

<p align="center">
  <strong>纯原生 Canvas 2D · 零第三方依赖 · 跨重启记住选择 · 开箱即用无感守护</strong>
</p>

<p align="center">
  <img src="./assets/readme/demo.webp" width="100%"
       alt="AGY Seasonal Touches live Canvas 2D animation preview showing Spring Sakura, Summer Firefly, Autumn Lantern, and Winter Fireworks">
</p>

<p align="center">
  <a href="https://l-yifan.github.io/agy-seasonal-touches/preview.html"><strong>🌐 在线交互预览（12 套预设 · 深/浅主题 · 打字与发送爆发） →</strong></a>
</p>

---

## 快速开始

### 1. 作为 Antigravity 插件安装（推荐）

将本仓库克隆到 Antigravity 的全局插件目录：

```bash
# Windows (PowerShell)
git clone https://github.com/L-yifan/agy-seasonal-touches.git "$env:USERPROFILE\.gemini\config\plugins\agy-seasonal-touches"

# macOS / Linux
git clone https://github.com/L-yifan/agy-seasonal-touches.git ~/.gemini/config/plugins/agy-seasonal-touches
```

重启或在插件管理器中启用 `agy-seasonal-touches`。内置的零依赖 MCP 守护服务会随 Antigravity 自动启动并静默挂载，**无需打开终端执行任何命令**。

### 2. 日常切换

- **悬浮切换**：将鼠标移到输入框**上沿特效区**，点击右上角浮现的 `28×28` 毛玻璃星芒按钮，展开 `4×3` 面板自由切换预设、「按月自动」或「关闭」（右键输入框上沿同样可唤出）。
- **对话切换**：直接对 Agent 说「把四季彩蛋切到跨年烟火」。
- **记忆偏好**：无论从面板还是对话切换，选择都会原子写入本地状态文件，**重启 Antigravity（即使本地端口变化）仍保持你的选择**，并同步到所有已打开窗口。

### 3. 在线 / 离线预览

直接打开 **[在线交互工作台](https://l-yifan.github.io/agy-seasonal-touches/preview.html)**（由 GitHub Pages 托管），或在本地用浏览器打开 [`preview.html`](./preview.html)，即可在 1:1 仿真输入框中对比 12 套预设与深/浅主题，并体验打字与发送爆发效果。

---

## 12 套预设（4 季 × 3 套）

<p align="center">
  <img src="./assets/readme/presets.webp" width="100%"
       alt="All 12 AGY Seasonal Touches presets rendered in dark mode across Spring, Summer, Autumn, and Winter">
</p>

| 季节 | 预设 | ID | 视觉与交互亮点 |
| :--- | :--- | :--- | :--- |
| **春** | 樱花落英 | `spring-sakura` | 粉白花瓣滑翔着陆 + 角落樱枝花苞，打字旋起樱吹雪 |
| **春** | 春雨露珠 | `spring-rain` | 渐变羽化柔雨丝 + 浅水波纹积水与垂挂水珠 |
| **春** | 蒲公英絮 | `spring-dandelion` | 轻盈绒絮缓冲停驻 + 角落柔焦绒球，打字顺风逐朵起飞 |
| **夏** | 盛夏星空 | `summer-meteor` | 恒星色温四芒星辉 + 流星掠过顶边星辉映光 |
| **夏** | 夏日潮汐 | `summer-tide` | 暖金细沙与双层涌退潮汐，打字退潮湿沙收干 |
| **夏** | 夏夜萤火 | `summer-firefly` | 丛生草簇与萤火流光（浅色主题切换为树荫日光斑） |
| **秋** | 红枫落叶 | `autumn-maple` | 琥珀枫叶滑行贴边 + 角落细线浮雕枫叶 |
| **秋** | 银杏金雨 | `autumn-ginkgo` | 金黄扇叶旋落贴边 + 角落叠层银杏柔焦剪影 |
| **秋** | 秋夜天灯 | `autumn-lantern` | 柔弧宣纸孔明灯摇曳升空 + 放飞顶边暖光映照 |
| **冬** | 冬日初雪 | `winter-snow` | 高保真分形霜花与动态积雪脊（检测到官方雪花时自动避让） |
| **冬** | 跨年烟火 | `winter-fireworks` | 琥珀金 / 冰川蓝 / 玫瑰紫发丝垂落微烟花 + 顶边局部映光 |
| **冬** | 檐下灯串 | `winter-lights` | 微风悬链线香槟金玻璃灯珠 + 柔光巡游与冬夜微尘 |

---

## 为什么轻量又稳定

<p align="center">
  <img src="./assets/readme/architecture-layers.svg" width="100%"
       alt="Dual-layer Canvas 2D composer architecture and lightweight MCP watcher with cross-restart state persistence">
</p>

- **零依赖、低常驻开销**：载荷按 `mtime + size` 内存缓存且仅在存在未挂载窗口时读取；守护轮询带单飞锁并从 `1.5s` 自动退避至 `6s`。
- **渲染不拖慢打字**：主题与官方雪花状态按快照 diff 门控，`tickTop` 使用缓存主题模式，弹窗打开时跳过指针命中检测，流式输出期间零多余角画布重绘。
- **跨重启稳定记忆**：偏好通过原子写（唯一临时文件 + 瞬时错误重试与清理）持久化于 `~/.gemini/antigravity/plugin_data/agy-seasonal-touches/state.json`，不受 Antigravity 动态本地端口影响；损坏数据安全回退。
- **严格本地边界**：仅校验并连接 `127.0.0.1` / `localhost` / `[::1]` 匹配端口的 `ws://` 目标，HTTP 探测带超时，WebSocket 断连立即释放；不修改任何官方安装文件。

---

## 独立 CLI 用法（可选）

不通过插件管理器时，也可以用 Node.js 22+ 直接运行：

```bash
node inject.js --daemon                          # 后台静默守护（新开/重启窗口自动生效）
node inject.js --daemon --preset=winter-fireworks # 指定初始预设启动守护
node inject.js                                   # 单次注入
node inject.js --status                          # 查看守护状态
node remove.js                                   # 停止守护并无痕卸载（恢复官方冬雪，保留偏好）
```

---

## 运行前提与说明

- 需要 **Node.js 22+** 及 Antigravity 已开启远程调试端口（自动发现 `DevToolsActivePort`，也可通过 `--port=9222` 手动指定）。
- 本项目不修改任何 Antigravity 二进制或安装目录文件，可与 `obsidian-prism` 等美化插件共存，随时一键卸载。
- 开源协议：[MIT License](./LICENSE)。本项目为独立社区作品，与 Google LLC 无官方关联。
