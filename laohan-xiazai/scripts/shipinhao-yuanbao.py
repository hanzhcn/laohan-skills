#!/usr/bin/env python3
"""视频号下载 — 元宝凭证方案（skill 自包含脚本）。

链路：
  1. login   : playwright 打开 yuanbao.tencent.com（需用户微信扫码登录，
               人工动作 AI 无法代替），登录后采集 cookie（hy_user+hy_token）
               + 登录态元宝 API 请求头，0600 原子存
               ~/.local/share/laohan-xiazai/yuanbao-cred.json
  2. download: POST 元宝 get_parse_result → data.playable_url 提取 token/eid
               → POST channels get_feed_info → h264/h265 videoUrl → 下载
               （.part 中间文件 + 大小/类型校验后转正）

用法：
  python3 shipinhao-yuanbao.py login                 # 首次登录采集（弹浏览器扫码）
  python3 shipinhao-yuanbao.py status                # 凭证状态（本地存在性）
  python3 shipinhao-yuanbao.py resolve "分享文本或链接"   # 只取地址并检查，不下载、不写文件
  python3 shipinhao-yuanbao.py "分享文本或链接" --allow-host <视频主机>
                                                    # 下载（落 ~/Downloads）；视频主机须显式许可
  python3 shipinhao-yuanbao.py check-url <url> [--resolve]  # 纯解析检查（加 --resolve 只做解析）

防御边界（2026-12-08）：
  · 只向两个固定 https 接口主机发请求：TLS 主机校验、不跟重定向、不继承环境/系统代理。
  · 站点返回的视频地址：仅 https、443、DNS 主机名，且全部解析结果为公网地址才可能下载；
    主机未获显式许可（--allow-host 或 SHIPINHAO_MEDIA_HOSTS）时默认不下载，退出码 3。
  · 实际连接只用同一次解析验证过的地址（不按主机名二次解析），TLS 的 SNI 与证书校验仍用原主机名；
    重定向只报状态码，不回显目标地址（可能带签名参数）。

依赖：python3 + playwright(login 用；download 仅标准库)。
  pip3 install playwright && playwright install chromium

注意：接口为逆向元宝/视频号行为，随时可能失效（已知：Step2 合法返回 201）。
"""
from __future__ import annotations

import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CRED_PATH = os.path.abspath(os.path.expanduser(
    os.environ.get("SHIPINHAO_CRED", "~/.local/share/laohan-xiazai/yuanbao-cred.json")))
DOWNLOAD_DIR = os.path.expanduser("~/Downloads")
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36")
YUANBAO_PARSE = "https://yuanbao.tencent.com/api/weixin/get_parse_result"
FEED_API = "https://channels.weixin.qq.com/finder-preview/api/feed/get_feed_info"
LOGIN_URL = "https://yuanbao.tencent.com/"
LOGIN_TIMEOUT_S = 300
# 固定接口主机（既有实际域，来自本脚本 2026-10-21/10-27 的实测链路；未在 2026-12-08 联网复测）
API_HOSTS = ("yuanbao.tencent.com", "channels.weixin.qq.com")
_CGNAT = ipaddress.ip_network("100.64.0.0/10")
_HOST_RE = re.compile(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?")


def cred_ok(cred) -> bool:
    """严格校验：dict 结构 + cookie 键值对里同时有 hy_user 与 hy_token。"""
    if not isinstance(cred, dict):
        return False
    cookie = cred.get("cookie")
    if not isinstance(cookie, str) or not cookie:
        return False
    pairs = dict(kv.split("=", 1) for kv in cookie.split("; ") if "=" in kv)
    return "hy_user" in pairs and "hy_token" in pairs


def load_cred() -> dict | None:
    try:
        with open(CRED_PATH, encoding="utf-8") as f:
            cred = json.load(f)
        return cred if cred_ok(cred) else None
    except (OSError, ValueError):
        return None


def save_cred_atomic(cred: dict) -> None:
    """0600 原子写：临时文件 + rename，避免宽权限窗口与中断残留。"""
    os.makedirs(os.path.dirname(CRED_PATH), exist_ok=True)
    tmp = CRED_PATH + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(cred, f, ensure_ascii=False, indent=2)
    os.replace(tmp, CRED_PATH)
    os.chmod(CRED_PATH, 0o600)


def cmd_status() -> int:
    cred = load_cred()
    if cred:
        print(f"✓ 凭证本地有效（结构完整）：{CRED_PATH}（saved_at={cred.get('saved_at', '?')}）")
        print("  注：仅验证本地结构，未向服务器验证；失效会在下载时报 401/403")
        return 0
    print(f"✗ 无有效凭证。运行: python3 {sys.argv[0]} login")
    return 1


def cmd_login() -> int:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("缺 playwright。安装：pip3 install playwright && playwright install chromium")
        return 2
    cred = {"headers": {}, "cookie": "", "saved_at": time.strftime("%Y-%m-%d %H:%M:%S")}
    print("=" * 56)
    print("⚠️  需要你操作：即将打开浏览器窗口 → 用微信扫码登录腾讯元宝")
    print("    · 人工扫码动作，AI 无法代替；最长等 5 分钟")
    print("    · 登录后停留 3 秒采集请求头；凭证只存本机（0600），不上传")
    print("=" * 56)
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=False)
        except Exception:
            browser = p.chromium.launch(headless=False)
        ctx = browser.new_context(user_agent=UA)
        page = ctx.new_page()
        logged_in = {"ok": False}

        def on_request(req):
            # 只在登录态确立后记录元宝 API 请求头（避免冻结匿名会话头）
            if logged_in["ok"] and "/api/" in req.url and "yuanbao.tencent.com" in req.url:
                for k, v in req.headers.items():
                    if k.lower().startswith(("x-", "t-")):
                        cred["headers"][k] = v

        page.on("request", on_request)
        page.goto(LOGIN_URL)
        deadline = time.time() + LOGIN_TIMEOUT_S
        while time.time() < deadline:
            cookies = {c["name"]: c["value"] for c in ctx.cookies(LOGIN_URL)}
            if "hy_user" in cookies and "hy_token" in cookies:
                logged_in["ok"] = True
                cred["cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
                break
            time.sleep(2)
        if logged_in["ok"]:
            time.sleep(3)  # 等登录态业务请求经过，采集最新请求头
            # 最后再刷一次 cookie（登录后可能更新）
            cookies = {c["name"]: c["value"] for c in ctx.cookies(LOGIN_URL)}
            cred["cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
        browser.close()
    if not cred_ok(cred):
        print("✗ 超时未捕获到登录态（hy_user+hy_token）。重跑 login 再试。")
        return 1
    save_cred_atomic(cred)
    print(f"✓ 凭证已保存：{CRED_PATH}（含 {len(cred['headers'])} 个登录态元宝请求头）")
    return 0


class ApiHttpError(Exception):
    def __init__(self, code: int):
        self.code = code


class UrlRefused(Exception):
    """目标地址未通过防御检查；消息可直接给用户看。"""


class RefusedRedirect(Exception):
    """只带状态码：重定向目标可能含签名参数，不回显。"""

    def __init__(self, code: int):
        super().__init__(f"HTTP {code}")
        self.code = code


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """任何重定向都不跟：重定向目标无法在原许可内核实。只报状态码，不回显目标地址。"""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RefusedRedirect(code)


def _tcp_connect(host: str, addrs: list, timeout):
    """只用同一次验证过的数字地址建连接，不按主机名做第二次解析。"""
    last = None
    for text in addrs:
        ip = ipaddress.ip_address(text)
        family = socket.AF_INET6 if ip.version == 6 else socket.AF_INET
        target = (text, 443, 0, 0) if ip.version == 6 else (text, 443)
        sock = None
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            sock.settimeout(timeout)
            sock.connect(target)
            return sock
        except OSError as error:
            last = error
            if sock is not None:
                sock.close()
    raise last if last is not None else OSError("无已验证地址")


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    """TLS 仍按原主机名做 SNI 与证书校验；TCP 只连已验证地址。"""

    def __init__(self, host, addrs, **kw):
        super().__init__(host, **kw)
        self._create_connection = (
            lambda address, timeout=socket._GLOBAL_DEFAULT_TIMEOUT, source_address=None:
            _tcp_connect(host, addrs, timeout))


class _PinnedHTTPSHandler(urllib.request.HTTPSHandler):
    """实际连接入口：没有绑定「本次验证地址」的请求一律不连。"""

    def https_open(self, req):
        addrs = getattr(req, "pinned_addrs", None)
        host = parse_https_url(req.full_url)
        if not addrs:
            raise UrlRefused(f"请求未绑定已验证地址，不连接：{host}")

        def make(_host, **kw):
            return _PinnedHTTPSConnection(host, addrs=list(addrs), **kw)
        return self.do_open(make, req, context=self._context)


def _build_opener():
    od = urllib.request.OpenerDirector()
    for handler in (
            urllib.request.ProxyHandler({}),  # 不继承环境/系统代理
            _PinnedHTTPSHandler(context=ssl.create_default_context()),  # 普通 TLS 主机校验，只连已验证地址
            urllib.request.HTTPDefaultErrorHandler(),
            _NoRedirect(),
            urllib.request.HTTPErrorProcessor(),
            urllib.request.UnknownHandler()):
        od.add_handler(handler)
    return od


OPENER = _build_opener()


def parse_https_url(url) -> str:
    """纯解析（不联网）：只放行 https、DNS 主机名、无 userinfo、443 端口；返回小写主机名。"""
    if (not isinstance(url, str) or not url
            or any(ch.isspace() or ord(ch) < 32 or ch == "\\" for ch in url)):
        raise UrlRefused("地址为空或含空白、控制字符、反斜杠")
    try:
        u = urllib.parse.urlsplit(url)
        port = u.port
    except ValueError:
        raise UrlRefused("地址无法解析") from None
    if u.scheme.lower() != "https":
        raise UrlRefused("只允许 https")
    if u.username is not None or u.password is not None:
        raise UrlRefused("不接受带用户名密码的地址")
    if port not in (None, 443):
        raise UrlRefused("只允许 443 端口")
    host = (u.hostname or "").rstrip(".").lower()
    if not host or not _HOST_RE.fullmatch(host) or ".." in host:
        raise UrlRefused("主机名缺失或格式非法")
    if re.fullmatch(r"[0-9.]+", host):
        raise UrlRefused("不接受 IP 字面量主机")
    return host


def assert_public_host(host: str, resolver=None) -> list:
    """解析主机并要求全部结果为公网单播地址；解析失败即拒绝。只解析，不连接。"""
    resolver = resolver or socket.getaddrinfo
    try:
        infos = resolver(host, 443, type=socket.SOCK_STREAM)
    except (socket.gaierror, OSError, UnicodeError, ValueError):
        raise UrlRefused(f"主机解析失败：{host}") from None
    addrs = sorted({str(info[4][0]).split("%", 1)[0] for info in infos})
    if not addrs:
        raise UrlRefused(f"主机无解析结果：{host}")
    for text in addrs:
        try:
            ip = ipaddress.ip_address(text)
        except ValueError:
            raise UrlRefused(f"解析结果不是地址：{text}") from None
        embedded = [ip] + [e for e in (getattr(ip, "ipv4_mapped", None),
                                      getattr(ip, "sixtofour", None),
                                      getattr(ip, "teredo", None)) if e]
        for a in embedded:
            if (not a.is_global or a.is_multicast or a.is_reserved
                    or a.is_unspecified or (a.version == 4 and a in _CGNAT)):
                raise UrlRefused(f"解析到非公网地址 {text}，不访问")
    return addrs


def host_allowed(host: str, allow) -> bool:
    """显式许可：精确主机或其父域（`*.example.com` 与 `example.com` 同义）。"""
    for item in allow:
        item = str(item).strip().lower().lstrip("*.").rstrip(".")
        if item and (host == item or host.endswith("." + item)):
            return True
    return False


def post_json(url: str, body: dict, headers: str) -> dict:
    """只向固定接口主机发 POST：https、TLS 主机校验、公网解析、不跟重定向。"""
    host = parse_https_url(url)
    if host not in API_HOSTS:
        raise UrlRefused(f"接口主机不在固定清单内：{host}")
    addrs = assert_public_host(host)
    data = json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    req.pinned_addrs = addrs  # 连接只用这一次解析验证过的地址
    try:
        with OPENER.open(req, timeout=60) as resp:
            raw = resp.read().decode()
    except urllib.error.HTTPError as e:
        raise ApiHttpError(e.code) from None
    except RefusedRedirect as e:
        raise UrlRefused(f"接口返回重定向（HTTP {e.code}），已拒绝") from None
    return json.loads(raw) if raw.strip() else {}


def extract_share_url(text: str) -> str:
    """只认 weixin.qq.com 及其子域下的分享链接（链接只作接口参数，本脚本不访问它）。"""
    for m in re.finditer(r"https?://[^\s\"'<>,，。；！？]+", text):  # 剔除中英尾部标点
        url = m.group(0)
        try:
            host = (urllib.parse.urlsplit(url).hostname or "").lower()
        except ValueError:
            continue
        if host == "weixin.qq.com" or host.endswith(".weixin.qq.com"):
            return url
    print("✗ 未识别到视频号分享链接（须为 weixin.qq.com 域下的链接）")
    sys.exit(1)


def sanitize_filename(name: str) -> str:
    """按 UTF-8 字节数截断（保留扩展名余量），防 4 字节字符超文件系统限制。"""
    out = re.sub(r"[^\w\-.]+", "_", name).strip("_") or "shipinhao"
    return out.encode("utf-8")[:200].decode("utf-8", errors="ignore")


def resolve_media(share_text: str):
    """元宝→视频号两个固定接口，返回 (video_url, description, eid)；失败返回 None。不写文件。"""
    cred = load_cred()
    if not cred:
        print("✗ 凭证缺失/过期。运行: python3 %s login" % sys.argv[0])
        return None
    share_url = extract_share_url(share_text)
    h1 = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Origin": "https://yuanbao.tencent.com",
        "Referer": "https://yuanbao.tencent.com/",
        "User-Agent": UA,
        "Cookie": cred["cookie"],
        **cred.get("headers", {}),
    }
    try:
        r1 = post_json(YUANBAO_PARSE, {"type": "video_channel_url", "url": share_url, "scene": 1}, h1)
    except UrlRefused as e:
        print(f"✗ 接口地址未通过防御检查，未发请求：{e}")
        return None
    except ApiHttpError as e:
        if e.code in (401, 403):
            print("✗ 凭证过期（HTTP %d）。重跑 login。" % e.code)
            return None
        print(f"✗ 元宝接口异常（HTTP {e.code}），接口可能变更")
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        print("✗ 元宝接口网络/响应异常，稍后重试或检查接口变更")
        return None
    playable = (r1.get("data") or {}).get("playable_url")
    if not playable:
        print("✗ 元宝未返回 playable_url（视频可能被删/限流，接口可能变更）")
        return None
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(playable).query))
    token, eid = q.get("token"), q.get("eid")
    if not (token and eid):
        print("✗ playable_url 缺 token/eid 参数")
        return None

    _rid = str(int(time.time() * 1000))
    feed_url = FEED_API + "?_rid=" + _rid + "&_pageUrl=" + urllib.parse.quote(
        "https://channels.weixin.qq.com/finder-preview/pages/feed", safe="")
    h2 = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Origin": "https://channels.weixin.qq.com",
        "Referer": ("https://channels.weixin.qq.com/finder-preview/pages/feed"
                    "?entry_card_type=48&comment_scene=39&appid=0&token="
                    + urllib.parse.quote(token, safe="") + "&entry_scene=0&eid="
                    + urllib.parse.quote(eid, safe="")),
        "User-Agent": UA,
    }
    try:
        r2 = post_json(feed_url, {"baseReq": {"generalToken": token}, "exportId": eid}, h2)
    except UrlRefused as e:
        print(f"✗ 接口地址未通过防御检查，未发请求：{e}")
        return None
    except (ApiHttpError, urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        print("✗ feed 接口异常（201 是合法状态码，此异常为真失败）")
        return None
    info = (r2.get("data") or {}).get("feedInfo") or r2.get("data") or {}
    video = ((info.get("h264VideoInfo") or {}).get("videoUrl")
             or (info.get("h265VideoInfo") or {}).get("videoUrl")
             or info.get("videoUrl"))
    if not video:
        print("✗ feed 未返回视频地址（接口可能变更）")
        return None
    return video, (info.get("description") or eid), eid


def open_media(video: str, addrs=None):
    """下载的实际连接入口：只用刚验证的那一次解析结果连接，TLS 按原主机名校验，不跟重定向。"""
    host = parse_https_url(video)
    if addrs is None:
        addrs = assert_public_host(host)
    req = urllib.request.Request(video, headers={"User-Agent": UA})
    req.pinned_addrs = addrs
    return OPENER.open(req, timeout=300)


def _drop(part: str) -> None:
    if os.path.exists(part):
        os.remove(part)


def cmd_resolve(share_text: str) -> int:
    """无副作用入口：只调固定接口并报告视频地址与检查结论，不下载、不写文件。"""
    got = resolve_media(share_text)
    if got is None:
        return 1
    video, desc, _eid = got
    try:
        host = parse_https_url(video)
        addrs = assert_public_host(host)
    except UrlRefused as e:
        print(f"✗ 站点返回的视频地址未通过检查：{e}")
        return 1
    print(f"✓ 描述：{str(desc)[:80]}")
    print(f"✓ 视频主机：{host}（公网解析 {', '.join(addrs[:4])}）——未下载")
    print(f'  确认可信后下载：python3 {sys.argv[0]} "<分享文本>" --allow-host {host}')
    return 0


def cmd_download(share_text: str, allow: list) -> int:
    got = resolve_media(share_text)
    if got is None:
        return 1
    video, desc, eid = got
    try:
        host = parse_https_url(video)
        addrs = assert_public_host(host)
    except UrlRefused as e:
        print(f"✗ 站点返回的视频地址未通过检查，未下载：{e}")
        return 1
    if not host_allowed(host, allow):
        print(f"⚠ 已取到视频地址但未下载：主机 {host} 不在本次许可内"
              f"（公网解析 {', '.join(addrs[:3])}）")
        print(f"  确认该主机可信后重跑并加 --allow-host {host}"
              "（或设 SHIPINHAO_MEDIA_HOSTS），否则按 references/other-platforms.md 的手工流程获取")
        return 3

    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    base = sanitize_filename(str(desc)) + f"_{eid[-8:]}"
    out = os.path.join(DOWNLOAD_DIR, base + ".mp4")
    part = out + ".part"
    print(f"下载中 → {out}")
    try:
        with open_media(video, addrs) as resp, open(part, "wb") as f:
            ctype = resp.headers.get("Content-Type", "")
            if "text/html" in ctype.lower():
                print("✗ 返回的是 HTML 页面不是视频（链接被拦截/过期）")
                _drop(part)
                return 1
            while True:
                chunk = resp.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
    except UrlRefused as e:
        print(f"✗ 站点返回的视频地址未通过检查，未下载：{e}")
        _drop(part)
        return 1
    except RefusedRedirect as e:
        print(f"✗ 视频地址返回重定向（HTTP {e.code}），已拒绝；不跟、不回显目标地址")
        _drop(part)
        return 1
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"✗ 下载失败（{type(e).__name__}），CDN 链接可能过期，重跑一次")
        _drop(part)
        return 1
    size = os.path.getsize(part) if os.path.exists(part) else 0
    if size < 10240:  # <10KB 视为异常（正常视频远大于此）
        print(f"✗ 下载内容过小（{size}B），疑似拦截页/坏数据，已丢弃")
        _drop(part)
        return 1
    if os.path.exists(out):
        print(f"⚠ 已有同名文件，保留旧文件：{out}（本次存 {base}_new.mp4）")
        out = os.path.join(DOWNLOAD_DIR, base + "_new.mp4")
    os.replace(part, out)
    print(f"✓ 完成：{out}（{os.path.getsize(out) / 1048576:.1f} MB）")
    return 0


def cmd_check_url(argv: list) -> int:
    """纯解析入口：不加 --resolve 时零网络、零文件写入。"""
    do_resolve = "--resolve" in argv
    urls = [a for a in argv if a != "--resolve"]
    if len(urls) != 1:
        print("用法: python3 %s check-url <url> [--resolve]" % sys.argv[0])
        return 2
    try:
        host = parse_https_url(urls[0])
        addrs = assert_public_host(host) if do_resolve else None
    except UrlRefused as e:
        print(f"REFUSED {e}")
        return 1
    print(f"OK host={host}" + (f" addrs={','.join(addrs)}" if addrs else "（未解析；加 --resolve 只做解析检查）"))
    return 0


def main() -> int:
    args = sys.argv[1:]
    allow = [x for x in os.environ.get("SHIPINHAO_MEDIA_HOSTS", "").split(",") if x.strip()]
    rest = []
    i = 0
    while i < len(args):
        if args[i] == "--allow-host" and i + 1 < len(args):
            allow.append(args[i + 1])
            i += 2
            continue
        rest.append(args[i])
        i += 1
    args = rest
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if args[0] == "login":
        return cmd_login()
    if args[0] == "status":
        return cmd_status()
    if args[0] == "resolve":
        return cmd_resolve(" ".join(args[1:]))
    if args[0] == "check-url":
        return cmd_check_url(args[1:])
    return cmd_download(" ".join(args), allow)


if __name__ == "__main__":
    sys.exit(main())
