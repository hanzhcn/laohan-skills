# 评论采集

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），内容为原文。

## 评论采集

> 详查命令见 `references/other-platforms.md`。`opencli 2.2+` 是评论主力（覆盖 B站/小红书/抖音/知乎/微博/YouTube/即刻/知识星球/雪球/贴吧），MediaCrawler 只抓不写且禁商业，不装。

| 平台 | read 评论 | write 评论 | 命令 |
|------|----------|-----------|------|
| 抖音 | ✅（游标翻到底，可选带回复） | ❌ | `opencli douyin comments <target>`（兜底：`douyin-session` 适配器） |
| B站 | ✅（含楼中楼 `--parent`） | ✅ 发评论/回复 | `opencli bilibili comments <bvid>` / `comment <bvid> <msg>` |
| 小红书 | ✅（楼中楼 `--with-replies`） | ❌ | `opencli xiaohongshu comments <note-url>` |
| YouTube | ✅ | ✅（需 `--execute`） | `opencli youtube comments <url>` / `comment <url> <text>` |
| 知乎 | ✅ `answer-comments` | ✅ `comment <target> <text>` | 回答评论列表 / 发评论 |
| 微博 | ✅ | ❌ | `opencli weibo comments <id>` |
| 即刻 | ✅（post 含评论） | ✅ `comment <id> <text>` | `opencli jike post <id>` / `comment` |
| 知识星球 | ✅（topic 含评论） | ❌ | `opencli zsxq topic <id>` |
| 雪球 | ✅ | ❌ | `opencli xueqiu comments <symbol>` |
| 贴吧 | ✅（read 含回复） | ❌ | `opencli tieba read <id>` |
| **快手** | ❌ opencli 暂未覆盖 | ❌ | 下载走 KS-Downloader / 浏览器抓流；评论采集仍为缺口 |

批量评论/批量主页采集属爬虫框架范畴，不在本 skill（见「不适用场景」）；按需取评论走 opencli。
