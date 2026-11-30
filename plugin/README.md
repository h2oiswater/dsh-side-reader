# dsh side reader

在 DeepSeek Harness 会话旁阅读 PDF。把文件拖进右侧栏的书架，自动拆章，然后在原文和学习卡片间切换。

## 使用

1. 在 DeepSeek Harness 会话头部点击书籍图标，或在右侧栏的 `+` 菜单中打开 **dsh side reader**。
2. 点击「导入 PDF」，也可以把 PDF 拖进书架。
3. 在阅读器里切换「卡片 / 原文」。从卡片可以跳到相应原文页，使用 `←` / `→` 翻卡。
4. 可选用当前 DSH 模型生成本章精读卡，或提交自己的复述并请求理解评估。生成在宿主后台运行，切换章节后仍可从「生成任务」查看进度。
5. 回到书架可以查看近 30 天的阅读时长和卡片数。学习统计可以折叠。

PDF 需要有文本层。原文视图显示提取出来的文本，图片、表格和公式可能无法还原。扫描版 PDF 需要先做 OCR。

## 数据与模型调用

- PDF 在 DSH 宿主解析。原始文件、书架、已提交的复述和学习统计也保存在宿主。数据目录为 `$DSH_HOME/pdf2card`，未设置 `DSH_HOME` 时使用 `~/.dsh/pdf2card`。
- 阅读位置、未提交的复述草稿及部分显示偏好保存在浏览器。
- 确认生成精读卡后，会把当前章文本发送给所选模型提供方。请求理解评估时会发送卡片参考内容、相关页原文和你的复述。这两项操作都使用 DSH 的模型配置和额度。
- 原始 PDF 文件和学习统计不会发送给模型。公开版本从空书架开始，导入自己的 PDF 即可使用。

## 开发和本地安装

构建和测试使用 Node.js 24 及 pnpm。从仓库根目录运行：

```sh
cd plugin
pnpm --config.strict-dep-builds=false install --frozen-lockfile --ignore-scripts
npm run typecheck
npm test
npm run build
```

`npm run verify:ui` 用原创演示数据运行独立浏览器检查，需要 Chrome、`playwright-core` 和一对主版本匹配的 React / React DOM。可以通过 `CHROME_PATH`、`PLAYWRIGHT_CORE` 和 `PREVIEW_REACT_ROOT` 指定本机依赖的位置。

构建后，在 DSH 的插件页选择「添加插件」，使用这个 `plugin` 目录的绝对路径。也可以从仓库根目录执行 `npm pack ./plugin` 生成 `.tgz`，再把包交给 DSH 安装。每个 DSH profile 只需安装一个版本。若此前使用旧的本地 bundle，先禁用旧 bundle，再启用公开版本，两者使用相同的书架数据目录。

[npm 包与源代码仓库](https://github.com/h2oiswater/dsh-side-reader)
