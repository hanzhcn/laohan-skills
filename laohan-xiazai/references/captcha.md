# 人机验证应对

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），2026-12-31 明确合规与操作边界：
> **遇 CAPTCHA / Cloudflare Turnstile / reCAPTCHA / hCaptcha 等人机验证或反机器人门禁时，停止自动抓取并交还本人处理**（通过 `huashu-chrome` / `web-access` / 日常浏览器由用户亲自完成验证，绝不自动破解或绕过人机验证）。
>
> 本机仅停用 `ScraplingServer` MCP 以省上下文；普通公开网页的 TLS/指纹兼容与 JS 渲染请用 `scrapling extract` CLI（见 `references/media-tools.md`），不用于绕过人机验证。
