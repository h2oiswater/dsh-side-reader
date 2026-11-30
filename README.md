# dsh side reader

DeepSeek Harness 的右侧栏 PDF 阅读器。等待会话中的任务时，可以在旁边继续阅读、翻看精读卡片和记录理解。

## 功能预览

| 书架与读书统计 | 精读卡片 |
| :--: | :--: |
| ![书架显示阅读进度、今日读书统计与近 30 天热力图](docs/screenshots/bookshelf.png) | ![精读卡片显示问题、要点和书中代码示例](docs/screenshots/card.png) |
| **原文阅读** | **划词翻译** |
| ![原文阅读显示章节标题、页码与段落正文](docs/screenshots/original.png) | ![选中原文中的词组后，弹窗直接显示英文译文](docs/screenshots/selection-translation.png) |

截图使用原创演示书目，划词弹窗中的译文为演示结果。

- 导入带文本层的 PDF，自动拆章，在原文和卡片间切换。
- 从卡片跳回原文页，或用当前 DSH 模型生成精读卡、评估自己的复述。
- 在书架查看近 30 天的阅读时长和卡片数。
- 选中文字后，可在弹窗里翻译，或带着引用在 `dsh-side-reader` 工作区打开新会话。

[使用方法、数据说明与本地安装](plugin/README.md)
