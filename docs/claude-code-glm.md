# Claude Code + 智谱 GLM：国内大模型驱动 AI 编程助手

> 本页已迁移。教程正文的唯一源：[laohan-jiaocheng/references/claude-code-glm.md](../laohan-jiaocheng/references/claude-code-glm.md)。这个旧路径只为 README 和历史书签保留，不再更新。
>
> English: this guide moved to [laohan-jiaocheng/references/claude-code-glm.md](../laohan-jiaocheng/references/claude-code-glm.md).

旧版关于 `CLAUDE_CODE_AUTO_COMPACT_WINDOW` 的两处写法已被新版按模型取值取代，以新版为准：

- 旧「用 `[1m]` 时设为 `1000000`」：新版 `glm-5.3` 系与 `glm-5.2` 仍是 `1000000`，`glm-5.4`（模型名不带 `[1m]`）改为 `512000`。
- 旧「切回非 `[1m]` 模型时调回 `200000`」：与新版 `glm-5.3` 系 `1000000` 的口径冲突，不再使用；该变量全局生效、别设得比模型真实窗口大的提醒，新版已保留。

旧文看 Git 历史：`git show 29be0dc:docs/claude-code-glm.md`。
