# 人机验证应对

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），维护者本机已停用 Scrapling，下方第 1 条（Scrapling stealthy 的 `solve_cloudflare`）只适用于外部机器；本机遇人机验证先用 `chrome-use` / `huashu-chrome`，过不去就交还本人处理（`chrome-use session handoff` / `ask`）。

### 人机验证（CAPTCHA/Cloudflare）应对层

被 Turnstile/reCAPTCHA/hCaptcha/验证页拦截时的专门降级（2026-10-22 调研，来源标注见各条）：

**免费开源层（优先）**：
1. **Scrapling stealthy 的 `solve_cloudflare` 参数**（本 skill 已有，易被忽略）：`stealthy_fetch url=<url> solve_cloudflare=true`——自动过 Cloudflare Turnstile/Interstitial 质询，本机 MCP 直调零成本
2. **Camoufox**（定制 Firefox 反指纹构建，2026-10 评测"硬指纹对抗最佳"，实测可过 Turnstile）：`pip3 install -U camoufox[geoip] && camoufox fetch`（Python API：`AsyncCamoufox(humanize=True)` 配 playwright）；带代理时自动匹配地理位置指纹
3. **nodriver**（undetected-chromedriver 后继，Python 现代默认）：`pip3 install nodriver`；**SeleniumBase UC mode**（Cloudflare 场景评佳）：`pip3 install seleniumbase` 后 `with SB(uc=True)` 使用

**付费 API 层（可选，按量计费）**：CapSolver（约 0.8-1.2 美元/千次，Turnstile/reCAPTCHA/hCaptcha/GeeTest，capsolver.com）/ 2Captcha（1.45 美元/千次 Turnstile，2captcha.com）。**接入复杂度提示**：独立 widget 场景是"提交参数→取 token→回填"；Cloudflare **整页 challenge** 还需捕获 action/cData/chlPageData 并配合 UA 回调——按[2Captcha 官方文档](https://2captcha.com/api-docs/cloudflare-turnstile)的完整流程做，不要只取 token。**已知限制**（2026-04 争议）：部分观点认为 Turnstile 服务端指纹校验下纯 token 服务不可靠，此时用 Camoufox 类真实指纹浏览器更稳。

**边界**：仅用于个人一次性内容获取场景；不得用于批量滥用、登录爆破或违反目标站服务条款的用途——付费服务账号与法律风险自负。
