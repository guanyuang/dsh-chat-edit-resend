# 编辑并重新发送

受 DeepSeek 官方开源 [chat-demo](https://github.com/deepseek-ai/chat-demo) 的“编辑提问后重新生成”启发，为 DeepSeek Harness 的原生会话增加“编辑并重新发送”能力。当前版本 `0.1.1`，适配 DSH `0.4.0-rc.2` 系列。

## 使用

1. 在任意用户消息下方，点击复制按钮旁的铅笔图标（悬停或聚焦该消息后显示，触屏设备常显）。
2. 在弹窗中修改文字，点击“重新发送”，或按 `Ctrl/⌘ + Enter`。按 `Esc` 或点击遮罩取消。
3. 插件会从这条消息之前的位置创建一个新会话，打开它，并把修改后的文字作为下一条用户消息发送。
4. 原会话和原分支完整保留，两个会话可在左侧会话列表中切换。

## 与 chat-demo 的语义差异

chat-demo 的消息存在浏览器本地的可变树中，因此可以在同一会话内新增一个兄弟版本并切换分支。DSH 的会话日志是不可变事件流，所以本插件不修改任何历史事件，而是复用 DSH 的会话分叉能力：

- **旧会话**保留原始消息及其全部后续内容。
- **新会话**只继承被编辑消息之前的历史，然后写入并发送编辑后的消息。
- 新会话是独立的普通会话，不是 DSH 的侧边对话，也不会嵌套在原会话里。
- 此实现不会产生一个“在原会话内切换版本”的按钮；要回到原版本，请从左侧会话列表打开原会话。DSH 自带的助手回复分支按钮仍可用于从助手回复处分叉。

## 行为与限制

- 只支持纯文本用户消息。消息包含图片或文件等非文本内容时，不显示编辑按钮，以避免在分叉时丢失附件。
- 编辑会去掉文字首尾空白；中间换行和 Markdown 原样发送。
- 消息不可用、历史窗口尚未加载该事件、或权限不允许 `session/fork` 时，不会提供操作。
- 新会话创建后若自动发送失败，弹窗会锁定草稿、显示服务器返回的原因，并提供“打开新会话”以便在输入框中手动重试；新会话不会自动删除。
- 重新发送会在子会话中发起一次真实的模型请求，可能产生模型用量。
- 需要 DSH `0.4.0-rc.2` 系列提供的 `ctx.uiWorkspace.forkSession` 与 `ctx.sessions.using` 客户端 API。
- 极少数边界下，消息所在轮次之前的完整边界可能不在当前历史窗口中。此时插件会退回到轮次开始前或轮次开始处的事件，由 Host 补齐分叉闭合事件，可能多出一个空的已分叉轮次。若日志包含未落盘的读取时合成中断事件，精确 `atSeq` 分叉也可能失败并显示原因。

## 实现

- `client.js`：浏览器端模块。向 `conversation.chat.user-actions` 注册操作按钮，向 `shell.overlay` 注册编辑弹窗；通过当前会话的 `SessionBinding.eventSource` 找到消息，并按 DSH Host 的 `message-before` 规则计算消息之前的已完成前缀（避免把原来的 `turn/start`、`step/start` 或请求头带进分支；历史窗口不完整时退回到可用的事件）。提交时调用 `ctx.uiWorkspace.forkSession(..., { atSeq })` 和 `ctx.sessions.using(...).binding.session.prompt(...)`。
- `index.js`：空的宿主半边；本插件不注册 Remote、工具或会话事件。
- 不修改 DSH 安装目录、会话日志格式、模型提示词或用户配置，只在当前 profile 中增加一个 bundle。
- 数据只保存在 DSH 自身的会话日志中；插件不新增外部存储、不上传数据。

## 安装

### 从 GitHub 直接安装

1. 打开 DSH 的 **插件** 页面，点击 **添加插件**。
2. 填入仓库地址：`https://github.com/guanyuang/dsh-chat-edit-resend`。
3. 安装并按提示启用。

### 从插件市场索引安装

1. 打开 **插件 → 插件市场 / 发现 → 添加索引源**。
2. 推荐填入 Git 索引源：
   `git+https://github.com/guanyuang/dsh-chat-edit-resend.git?path=market%2Findex.json&ref=main`
   如果 raw 地址可以访问，也可以使用：
   `https://raw.githubusercontent.com/guanyuang/dsh-chat-edit-resend/main/market/index.json`
3. 搜索 **编辑并重新发送** 并安装。

### 卸载

在 **插件** 页禁用或移除 **Edit and resend / 编辑并重新发送**。禁用后按钮和弹窗不再出现，已创建的分支不受影响。

## 本地验证

```powershell
npm test
```

测试不连接模型或网络，验证消息读取、分叉切点、取消、创建失败、发送失败和忙碌状态等客户端流程。真实 UI 上的按钮、弹窗渲染、键盘焦点和端到端模型请求仍需在桌面端手动验收。

## 许可证与致谢

本项目使用 [MIT License](LICENSE)。交互灵感来自 DeepSeek 官方开源项目 [chat-demo](https://github.com/deepseek-ai/chat-demo)；本插件的实现代码为独立编写，不包含 chat-demo 的源码或构建产物。
