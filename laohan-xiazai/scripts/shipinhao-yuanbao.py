#!/usr/bin/env python3
"""视频号下载 — 元宝登录态主路线 + 公开元信息直读 + TikHub V2 付费兜底（含纯 Python ISAAC64 解密）。

路线：
  0. meta      : 零登录直调 channels.weixin.qq.com get_feed_info(shortUri) 读标题/作者/封面/图集
  1. 元宝路线   :
     · 方式 1A（浏览器页内 $webApi 桥接，推荐、免导出 Cookie）：
       用 `browser-js <链接>` 生成脚本，在已登录元宝的 Chrome 页内执行拿 `playable_url`
       → 直接传给本脚本下载（跳过元宝 Step 1，走固定接口 Step 2 + SSRF 防护下载）
     · 方式 1B（独立 CLI 凭证）：
       `login` 弹浏览器由用户扫码登录元宝（0600 原子存本地凭证）
       → `POST get_parse_result` 换 `token/eid` → `POST get_feed_info` → 下载未加密 MP4
  2. TikHub V2 : 显式执行 `tikhub` 子命令时启用（按次计费 0.01 美元/次，读 env `TIKHUB_API_KEY`），
                 自动下载并在本地用纯 Python ISAAC64 解密前 128KB 加密头，校验 MP4 `ftyp` 签名。

用法：
  python3 shipinhao-yuanbao.py meta "分享文本或链接" [--json]       # 零登录读元信息，不下载
  python3 shipinhao-yuanbao.py browser-js "分享文本或链接"          # 打印 chrome-use eval 可用的 $webApi JS
  python3 shipinhao-yuanbao.py login                                # 首次登录采集（弹浏览器扫码）
  python3 shipinhao-yuanbao.py status                               # 凭证状态（本地存在性）
  python3 shipinhao-yuanbao.py resolve "分享文本或链接/playable_url" # 只取地址并检查，不下载、不写文件
  python3 shipinhao-yuanbao.py "分享文本或链接/playable_url" [--out-dir DIR] [--allow-host H] [--strict-host]
  python3 shipinhao-yuanbao.py tikhub "分享文本/链接/object_id" [--resolve] [--out-dir DIR] [--allow-host H]
  python3 shipinhao-yuanbao.py decrypt <enc.mp4> <out.mp4> <decode_key>  # 离线解密视频号加密 MP4
  python3 shipinhao-yuanbao.py check-url <url> [--resolve]          # 纯解析检查（加 --resolve 只做解析）

防御边界：
  · 接口请求仅发往固定 https 主机（元宝/视频号：`yuanbao.tencent.com`、`channels.weixin.qq.com`；
    显式 `tikhub` 子命令：`api.tikhub.io`）：TLS 主机校验、公网单播解析、连接绑定同次解析地址、
    不跟重定向、不继承环境/系统代理。
  · 媒体下载：仅 https、443、DNS 主机名、全公网单播解析、同次解析连接绑定、不跟重定向。
    CLI 默认放行官方视频号 CDN 后缀（video.qq.com / weixin.qq.com / qpic.cn / gtimg.com）；
    其余主机须 --allow-host / SHIPINHAO_MEDIA_HOSTS 显式许可，否则以退出码 3 拒绝；
    传 --strict-host 可关闭默认后缀表。

依赖：python3 标准库（仅 `login` 需 playwright）。
"""
from __future__ import annotations

import http.client
import ipaddress
import json
import os
import random
import re
import socket
import ssl
import struct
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
FEED_PAGE = "https://channels.weixin.qq.com/finder-preview/pages/feed"
LOGIN_URL = "https://yuanbao.tencent.com/"
LOGIN_TIMEOUT_S = 300
TIKHUB_VIDEO_API = "https://api.tikhub.io/api/v1/wechat_channels/v2/fetch_video_detail"

# 固定接口主机
API_HOSTS = ("yuanbao.tencent.com", "channels.weixin.qq.com")
TIKHUB_API_HOSTS = ("api.tikhub.io",)
# 官方视频号/微信媒体 CDN 后缀（仅用于 CLI 默认放行与官方媒体 http→https 升级；cmd_download 仍严格按传入 allow 判定）
DEFAULT_MEDIA_HOSTS = ("video.qq.com", "tc.qq.com", "wxs.qq.com", "weixin.qq.com", "qpic.cn", "gtimg.com")
AUTH_ERROR_CODES = frozenset({"20000", "401", "1001", "20036"})
WECHAT_ENC_LEN = 131072  # 微信视频号加密前 128 KB

_CGNAT = ipaddress.ip_network("100.64.0.0/10")
_HOST_RE = re.compile(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?")
_SPH_PATH_RE = re.compile(r"^/sph/([A-Za-z0-9_-]+)/?$")
_U64 = 0xFFFFFFFFFFFFFFFF
_YUANBAO_AGENT_ID = "naQivTmsDa/cf4d0079-ed1b-4c55-a3f3-2ca1379727d1"


# --------------------------------------------------------------------------- 凭证管理
def _parse_cookie_pairs(cookie: str) -> dict:
    return dict(kv.split("=", 1) for kv in cookie.split("; ") if "=" in kv)


def _baseline_yuanbao_headers(cookie: str) -> dict:
    pairs = _parse_cookie_pairs(cookie)
    user = pairs.get("hy_user", "").strip()
    base = {
        "X-Requested-With": "XMLHttpRequest",
        "X-Source": "web",
        "X-Platform": "mac",
        "X-Language": "zh-CN",
        "X-AgentID": _YUANBAO_AGENT_ID,
    }
    if user:
        base["X-Id"] = user
        base["T-Userid"] = user
    return base


def cred_ok(cred) -> bool:
    """严格校验：dict 结构 + cookie 键值对里同时有 hy_user 与 hy_token。"""
    if not isinstance(cred, dict):
        return False
    cookie = cred.get("cookie")
    if not isinstance(cookie, str) or not cookie:
        return False
    pairs = _parse_cookie_pairs(cookie)
    return bool(pairs.get("hy_user")) and bool(pairs.get("hy_token"))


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
        print("  注：仅验证本地结构，未向服务器验证；失效会在下载时报 401/403 或业务码 20000")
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
            if cookies.get("hy_user") and cookies.get("hy_token"):
                logged_in["ok"] = True
                cred["cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
                break
            time.sleep(2)
        if logged_in["ok"]:
            time.sleep(3)  # 等登录态业务请求经过，采集最新请求头
            cookies = {c["name"]: c["value"] for c in ctx.cookies(LOGIN_URL)}
            cred["cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
            merged = _baseline_yuanbao_headers(cred["cookie"])
            merged.update(cred["headers"])
            cred["headers"] = merged
        browser.close()
    if not cred_ok(cred):
        print("✗ 超时未捕获到登录态（hy_user+hy_token）。重跑 login 再试。")
        return 1
    save_cred_atomic(cred)
    print(f"✓ 凭证已保存：{CRED_PATH}（含 {len(cred['headers'])} 个登录态元宝请求头）")
    return 0


# --------------------------------------------------------------------------- 出站 SSRF 防御与连接绑定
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


def upgrade_official_media_https(url: str) -> str:
    """微信视频号原生 CDN 链接常下发 http://finder.video.qq.com/...；
    仅当目标属于官方媒体域后缀且无 userinfo、端口为默认 80 时升级为 https，
    其余 http:// 链接保持原样并由 parse_https_url 严格拒绝。
    """
    if not isinstance(url, str) or not url:
        return url
    try:
        u = urllib.parse.urlsplit(url)
        port = u.port
    except ValueError:
        return url
    if u.scheme.lower() != "http" or u.username is not None or u.password is not None:
        return url
    if port not in (None, 80):
        return url
    host = (u.hostname or "").rstrip(".").lower()
    if not host or not host_allowed(host, DEFAULT_MEDIA_HOSTS):
        return url
    return urllib.parse.urlunsplit(("https", host, u.path, u.query, u.fragment))


def post_json(url: str, body: dict, headers: dict, *, allowed_hosts=API_HOSTS, timeout: int = 60) -> dict:
    """只向固定接口主机发 POST：https、TLS 主机校验、公网解析、不跟重定向。"""
    host = parse_https_url(url)
    if host not in allowed_hosts:
        raise UrlRefused(f"接口主机不在固定清单内：{host}")
    addrs = assert_public_host(host)
    data = json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    req.pinned_addrs = addrs  # 连接只用这一次解析验证过的地址
    try:
        with OPENER.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        raise ApiHttpError(e.code) from None
    except RefusedRedirect as e:
        raise UrlRefused(f"接口返回重定向（HTTP {e.code}），已拒绝") from None
    return json.loads(raw) if raw.strip() else {}


# --------------------------------------------------------------------------- 链接提取与规范化
def extract_share_url(text: str) -> str:
    """只认 weixin.qq.com 及其子域下的分享链接（链接只作接口参数，本脚本不访问它）。"""
    for m in re.finditer(r"https?://[^\s\"'<>,，。；！？）】」』]+", text):  # 剔除中英尾部标点
        url = m.group(0).rstrip(".;:!?)]}")
        try:
            host = (urllib.parse.urlsplit(url).hostname or "").lower()
        except ValueError:
            continue
        if host == "weixin.qq.com" or host.endswith(".weixin.qq.com"):
            return url
    print("✗ 未识别到视频号分享链接（须为 weixin.qq.com 域下的链接）")
    sys.exit(1)


def parse_target(text: str) -> dict:
    """识别视频号输入形态：
    - direct_feed: finder-preview/pages/feed?...&token=...&eid=...（可直接走 Step 2，免元宝）
    - sph: weixin.qq.com/sph/<id> 或 finder-preview/pages/sph?id=<id>（规范化为短链）
    """
    raw_url = extract_share_url(text)
    u = urllib.parse.urlsplit(raw_url)
    q = dict(urllib.parse.parse_qsl(u.query))
    path = u.path or ""
    if "/finder-preview/pages/feed" in path and q.get("token") and q.get("eid"):
        return {
            "mode": "direct_feed",
            "token": q["token"],
            "eid": q["eid"],
            "url": raw_url,
        }
    m = _SPH_PATH_RE.match(path)
    if m:
        sph_id = m.group(1)
        return {
            "mode": "sph",
            "short_id": sph_id,
            "share_url": f"https://weixin.qq.com/sph/{sph_id}",
            "url": raw_url,
        }
    if "/finder-preview/pages/sph" in path and q.get("id"):
        sph_id = q["id"].strip()
        return {
            "mode": "sph",
            "short_id": sph_id,
            "share_url": f"https://weixin.qq.com/sph/{sph_id}",
            "url": raw_url,
        }
    return {
        "mode": "raw_weixin",
        "short_id": "",
        "share_url": raw_url,
        "url": raw_url,
    }


def sanitize_filename(name: str) -> str:
    """按 UTF-8 字节数截断（保留扩展名余量），防 4 字节字符超文件系统限制。"""
    out = re.sub(r"[^\w\-.]+", "_", name).strip("_") or "shipinhao"
    return out.encode("utf-8")[:200].decode("utf-8", errors="ignore")


def _generate_rid() -> str:
    return f"{int(time.time()):x}-" + "".join(random.choice("0123456789abcdef") for _ in range(8))


def _plain_html(text) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(text or ""))).strip()


# --------------------------------------------------------------------------- 微信视频号 ISAAC64 解密（纯 Python）
def _isaac_mix(a, b, c, d, e, f, g, h):
    a = (a - e) & _U64; f ^= h >> 9;  h = (h + a) & _U64
    b = (b - f) & _U64; g ^= (a << 9) & _U64;  a = (a + b) & _U64
    c = (c - g) & _U64; h ^= b >> 23; b = (b + c) & _U64
    d = (d - h) & _U64; a ^= (c << 15) & _U64; c = (c + d) & _U64
    e = (e - a) & _U64; b ^= d >> 14; d = (d + e) & _U64
    f = (f - b) & _U64; c ^= (e << 20) & _U64; e = (e + f) & _U64
    g = (g - c) & _U64; d ^= f >> 17; f = (f + g) & _U64
    h = (h - d) & _U64; e ^= (g << 14) & _U64; g = (g + h) & _U64
    return a, b, c, d, e, f, g, h


class Isaac64:
    """微信视频号 64 位 ISAAC PRNG（与 ltaoo/wx_channels_download decrypt.go 字节级一致）。"""

    def __init__(self, enc_key: int):
        if enc_key < 0 or enc_key > _U64:
            raise ValueError("decode_key 须为 64 位无符号整数")
        self.rand_cnt = 255
        self.seed = [0] * 256
        self.mm = [0] * 256
        self.aa = 0
        self.bb = 0
        self.cc = 0
        self._init(enc_key)

    def _init(self, enc_key: int) -> None:
        golden = 0x9E3779B97F4A7C13
        a = b = c = d = e = f = g = h = golden
        self.seed[0] = enc_key & _U64
        for _ in range(4):
            a, b, c, d, e, f, g, h = _isaac_mix(a, b, c, d, e, f, g, h)
        for i in range(0, 256, 8):
            a = (a + self.seed[i]) & _U64
            b = (b + self.seed[i + 1]) & _U64
            c = (c + self.seed[i + 2]) & _U64
            d = (d + self.seed[i + 3]) & _U64
            e = (e + self.seed[i + 4]) & _U64
            f = (f + self.seed[i + 5]) & _U64
            g = (g + self.seed[i + 6]) & _U64
            h = (h + self.seed[i + 7]) & _U64
            a, b, c, d, e, f, g, h = _isaac_mix(a, b, c, d, e, f, g, h)
            self.mm[i:i + 8] = [a, b, c, d, e, f, g, h]
        for i in range(0, 256, 8):
            a = (a + self.mm[i]) & _U64
            b = (b + self.mm[i + 1]) & _U64
            c = (c + self.mm[i + 2]) & _U64
            d = (d + self.mm[i + 3]) & _U64
            e = (e + self.mm[i + 4]) & _U64
            f = (f + self.mm[i + 5]) & _U64
            g = (g + self.mm[i + 6]) & _U64
            h = (h + self.mm[i + 7]) & _U64
            a, b, c, d, e, f, g, h = _isaac_mix(a, b, c, d, e, f, g, h)
            self.mm[i:i + 8] = [a, b, c, d, e, f, g, h]
        self._step()

    def _step(self) -> None:
        self.cc = (self.cc + 1) & _U64
        self.bb = (self.bb + self.cc) & _U64
        mm = self.mm
        seed = self.seed
        aa = self.aa
        bb = self.bb
        for i in range(256):
            r = i & 3
            if r == 0:
                aa = (~(aa ^ ((aa << 21) & _U64))) & _U64
            elif r == 1:
                aa = (aa ^ (aa >> 5)) & _U64
            elif r == 2:
                aa = (aa ^ ((aa << 12) & _U64)) & _U64
            else:
                aa = (aa ^ (aa >> 33)) & _U64
            aa = (aa + mm[(i + 128) & 255]) & _U64
            x = mm[i]
            y = (mm[(x >> 3) & 255] + aa + bb) & _U64
            mm[i] = y
            bb = (mm[(y >> 11) & 255] + x) & _U64
            seed[i] = bb
        self.aa = aa
        self.bb = bb

    def next_u64(self) -> int:
        res = self.seed[self.rand_cnt]
        if self.rand_cnt == 0:
            self._step()
            self.rand_cnt = 255
        else:
            self.rand_cnt -= 1
        return res


def generate_wechat_keystream(decode_key: int | str, length: int = WECHAT_ENC_LEN) -> bytes:
    """用 decode_key 生成微信视频号前 length 字节 XOR 密钥流（大端 8 字节块顺序）。"""
    key_int = int(str(decode_key).strip())
    ctx = Isaac64(key_int)
    blocks = (length + 7) // 8
    out = bytearray(blocks * 8)
    for idx in range(blocks):
        struct.pack_into(">Q", out, idx * 8, ctx.next_u64())
    return bytes(out[:length])


def decrypt_wechat_bytes(data: bytes, decode_key: int | str, enc_len: int = WECHAT_ENC_LEN) -> bytes:
    """对前 min(len(data), enc_len) 字节执行 XOR 解密，其余字节原样保留。"""
    n = min(len(data), enc_len)
    if n == 0:
        return bytes(data)
    ks = generate_wechat_keystream(decode_key, n)
    head = bytes(a ^ b for a, b in zip(data[:n], ks))
    return head + data[n:]


def is_mp4_header(data: bytes) -> bool:
    return len(data) >= 8 and data[4:8] == b"ftyp"


def decrypt_wechat_file(src_path: str, dst_path: str, decode_key: int | str, enc_len: int = WECHAT_ENC_LEN) -> bool:
    """流式解密视频号文件（只解密前 128KB，大文件低内存），返回解密后头是否含 MP4 ftyp。"""
    tmp = dst_path + ".dec.tmp"
    ok_mp4 = False
    try:
        with open(src_path, "rb") as fin, open(tmp, "wb") as fout:
            head = fin.read(enc_len)
            dec_head = decrypt_wechat_bytes(head, decode_key, enc_len)
            ok_mp4 = is_mp4_header(dec_head)
            fout.write(dec_head)
            while True:
                chunk = fin.read(1 << 20)
                if not chunk:
                    break
                fout.write(chunk)
        os.replace(tmp, dst_path)
    except Exception:
        _drop(tmp)
        raise
    return ok_mp4


# --------------------------------------------------------------------------- 公开元信息直读（免登录）
def fetch_public_meta(share_text: str) -> dict | None:
    """零登录直调 get_feed_info(shortUri)，拿标题/作者/封面/图集（一般不含视频流）。"""
    target = parse_target(share_text)
    if target["mode"] != "sph":
        print("✗ meta 仅支持 weixin.qq.com/sph/<id> 或 finder-preview/pages/sph?id=<id>")
        return None
    short_id = target["short_id"]
    headers = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Origin": "https://channels.weixin.qq.com",
        "Referer": f"https://channels.weixin.qq.com/finder-preview/pages/sph?id={urllib.parse.quote(short_id, safe='')}",
        "User-Agent": UA,
    }
    try:
        r = post_json(FEED_API, {"baseReq": {"generalToken": ""}, "shortUri": short_id}, headers)
    except UrlRefused as e:
        print(f"✗ 接口地址未通过防御检查：{e}")
        return None
    except (ApiHttpError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
        print(f"✗ 公开元信息接口异常：{type(e).__name__}")
        return None
    if r.get("errCode") not in (None, 0, "0"):
        print(f"✗ 接口返回错误 {r.get('errCode')}: {_plain_html(r.get('errMsg'))}")
        return None
    data = r.get("data") or {}
    feed = data.get("feedInfo") or {}
    author = data.get("authorInfo") or {}
    err = data.get("errMsg") or {}
    images = [p.get("url") for p in (feed.get("picInfo") or []) if isinstance(p, dict) and p.get("url")]
    bgm = feed.get("bgmInfo") or {}
    video = ((feed.get("h264VideoInfo") or {}).get("videoUrl")
             or (feed.get("h265VideoInfo") or {}).get("videoUrl")
             or feed.get("videoUrl") or "")
    return {
        "short_id": short_id,
        "share_url": target["share_url"],
        "author": author.get("nickname") or "",
        "title": feed.get("description") or "",
        "cover_url": feed.get("coverUrl") or (images[0] if images else ""),
        "images": images,
        "bgm_url": bgm.get("bgmUrl") or bgm.get("mediaStreamingUrl") or "",
        "has_video": bool(video),
        "video_url": video,
        "err_type": err.get("type") if isinstance(err, dict) else 0,
        "err_title": _plain_html(err.get("title")) if isinstance(err, dict) else "",
    }


def cmd_meta(share_text: str, as_json: bool = False) -> int:
    meta = fetch_public_meta(share_text)
    if meta is None:
        return 1
    if as_json:
        print(json.dumps(meta, ensure_ascii=False, indent=2))
        return 0
    print(f"✓ short_id：{meta['short_id']}")
    print(f"✓ 作者：{meta['author'] or '（空）'}")
    print(f"✓ 描述：{meta['title'][:120] or '（空）'}")
    print(f"✓ 封面：{'有' if meta['cover_url'] else '无'} | 图集：{len(meta['images'])} 张 | 公开视频流：{'有' if meta['has_video'] else '无（下载需元宝登录态或 TikHub V2）'}")
    if meta["err_title"]:
        print(f"⚠ 平台提示：{meta['err_title']}")
    return 0


# --------------------------------------------------------------------------- 浏览器 $webApi 桥接 JS 生成
def build_browser_eval_js(share_text: str) -> str:
    """生成可在已登录 yuanbao.tencent.com 页面执行的 async JS（chrome-use eval --stdin）。"""
    target = parse_target(share_text)
    share_url = target.get("share_url") or target["url"]
    return (
        "(async () => {\n"
        "  const webApi = window.$webApi;\n"
        "  if (!webApi?.getYbCommonHeaders || !webApi?.setContextualRequestHeaders) {\n"
        "    return { ok: false, code: 'YUANBAO_PAGE_NOT_READY' };\n"
        "  }\n"
        "  const baseHeaders = {\n"
        "    ...webApi.getYbCommonHeaders(),\n"
        "    'Accept': 'application/json, text/plain, */*',\n"
        "    'Content-Type': 'application/json',\n"
        "    'X-Requested-With': 'XMLHttpRequest'\n"
        "  };\n"
        "  const uReq = { url: '/api/getuserinfo', headers: { ...baseHeaders } };\n"
        "  await webApi.setContextualRequestHeaders(uReq);\n"
        "  const uResp = await fetch(uReq.url, { method: 'GET', credentials: 'include', headers: uReq.headers });\n"
        "  if (!uResp.ok) return { ok: false, code: 'YUANBAO_LOGIN_REQUIRED', status: uResp.status };\n"
        "  let uJson = {}; try { uJson = await uResp.json(); } catch (_) {}\n"
        "  const uData = (uJson && typeof uJson.data === 'object') ? uJson.data : uJson;\n"
        "  const uid = uData?.userId || uData?.userid || uData?.user_id || uData?.id || '';\n"
        f"  const pReq = {{ url: '/api/weixin/get_parse_result', headers: {{ ...baseHeaders, 'X-AgentID': {json.dumps(_YUANBAO_AGENT_ID)} }} }};\n"
        "  await webApi.setContextualRequestHeaders(pReq);\n"
        "  if (uid) { pReq.headers['T-UserID'] = String(uid); pReq.headers['X-ID'] = String(uid); }\n"
        "  const resp = await fetch(pReq.url, {\n"
        "    method: 'POST', credentials: 'include', headers: pReq.headers,\n"
        f"    body: JSON.stringify({{ type: 'video_channel_url', url: {json.dumps(share_url)}, scene: 1 }})\n"
        "  });\n"
        "  const text = await resp.text();\n"
        "  if (resp.status === 401 || resp.status === 403) return { ok: false, code: 'YUANBAO_LOGIN_REQUIRED', status: resp.status };\n"
        "  let data = {}; try { data = JSON.parse(text); } catch (_) { return { ok: false, code: 'INVALID_JSON', status: resp.status }; }\n"
        "  return { ok: resp.ok && Boolean(data?.data?.playable_url), status: resp.status, playable_url: data?.data?.playable_url || '', code: data?.error?.code || data?.code || '' };\n"
        "})()"
    )


# --------------------------------------------------------------------------- 元宝 + 视频号接口解析
def _fetch_feed_by_token(eid: str, token: str):
    """Step 2：用 token + eid 调 channels.weixin.qq.com get_feed_info，返回 (video_url, desc, eid) 或 None。"""
    feed_url = (FEED_API + "?_rid=" + _generate_rid() + "&_pageUrl="
                + urllib.parse.quote(FEED_PAGE, safe=""))
    h2 = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Origin": "https://channels.weixin.qq.com",
        "Referer": (f"{FEED_PAGE}?entry_card_type=48&comment_scene=39&appid=0&token="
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
    if r2.get("errCode") not in (None, 0, "0"):
        print(f"✗ feed 接口返回业务错误 {r2.get('errCode')}: {_plain_html(r2.get('errMsg'))}")
        return None
    data = r2.get("data") or {}
    info = data.get("feedInfo") or data or {}
    video = ((info.get("h264VideoInfo") or {}).get("videoUrl")
             or (info.get("h265VideoInfo") or {}).get("videoUrl")
             or info.get("videoUrl"))
    if not video:
        pics = [p.get("url") for p in (info.get("picInfo") or []) if isinstance(p, dict) and p.get("url")]
        err = data.get("errMsg") or {}
        if pics:
            print(f"✗ 该内容为图文/图集（含 {len(pics)} 张图片，无视频流）；可用 `meta --json` 取图片地址")
        elif isinstance(err, dict) and err.get("type"):
            print(f"✗ 视频号返回受限提示：{_plain_html(err.get('title'))} {_plain_html(err.get('content'))}".strip())
        else:
            print("✗ feed 未返回视频地址（视频可能受限/被删，可考虑 tikhub 兜底）")
        return None
    return upgrade_official_media_https(video), (info.get("description") or eid), eid


def resolve_media(share_text: str):
    """元宝→视频号两个固定接口，返回 (video_url, description, eid)；失败返回 None。不写文件。

    若输入已是带 token & eid 的 finder-preview/pages/feed 链接（如浏览器 $webApi 桥接返回），
    直接跳过 Step 1 元宝接口，无需本地 Cookie。
    """
    target = parse_target(share_text)
    if target["mode"] == "direct_feed":
        return _fetch_feed_by_token(target["eid"], target["token"])

    cred = load_cred()
    if not cred:
        print("✗ 凭证缺失/过期。运行: python3 %s login（或用 browser-js 走已登录 Chrome 元宝页）" % sys.argv[0])
        return None
    share_url = target.get("share_url") or target["url"]
    h1 = {
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Content-Type": "application/json",
        "Origin": "https://yuanbao.tencent.com",
        "Referer": "https://yuanbao.tencent.com/",
        "User-Agent": UA,
        "Cookie": cred["cookie"],
        **_baseline_yuanbao_headers(cred["cookie"]),
        **cred.get("headers", {}),
    }
    try:
        r1 = post_json(YUANBAO_PARSE, {"type": "video_channel_url", "url": share_url, "scene": 1}, h1)
    except UrlRefused as e:
        print(f"✗ 接口地址未通过防御检查，未发请求：{e}")
        return None
    except ApiHttpError as e:
        if e.code in (401, 403):
            print("✗ 凭证过期（HTTP %d）。重跑 login，或用 browser-js 走已登录 Chrome 元宝页。" % e.code)
            return None
        print(f"✗ 元宝接口异常（HTTP {e.code}），接口可能变更")
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        print("✗ 元宝接口网络/响应异常，稍后重试或检查接口变更")
        return None

    err_obj = r1.get("error") if isinstance(r1.get("error"), dict) else {}
    biz_code = str(err_obj.get("code") or r1.get("code") or "").strip()
    if biz_code in AUTH_ERROR_CODES:
        print(f"✗ 凭证过期（元宝业务码 {biz_code}）。重跑 login，或用 browser-js 走已登录 Chrome 元宝页。")
        return None

    data = r1.get("data") if isinstance(r1.get("data"), dict) else {}
    playable = data.get("playable_url") or data.get("playableUrl") or ""
    token = str(data.get("token") or data.get("generalToken") or "")
    eid = str(data.get("wx_export_id") or data.get("exportId") or data.get("export_id") or "")
    if playable:
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(playable).query))
        token = q.get("token") or token
        eid = q.get("eid") or eid
    if not (token and eid):
        msg = str(r1.get("msg") or err_obj.get("message") or "").strip()[:80]
        extra = f"（{msg}）" if msg else ""
        print(f"✗ 元宝未返回有效 playable_url / token / eid{extra}（视频可能受限/被删，或凭证失效）")
        return None

    return _fetch_feed_by_token(eid, token)


# --------------------------------------------------------------------------- TikHub V2 付费兜底
def resolve_tikhub(target_text: str):
    """调用 TikHub 微信视频号 V2 接口（0.01 美元/次，仅显式调用时触发）。

    返回 dict: {video_url, decode_key, title, id, author}；失败返回 None。
    """
    api_key = os.environ.get("TIKHUB_API_KEY", "").strip()
    if not api_key:
        print("✗ 缺少环境变量 TIKHUB_API_KEY（请通过受控环境注入，勿写死在代码/命令中）")
        return None
    raw = target_text.strip()
    if re.fullmatch(r"[0-9]{10,32}", raw):
        payload = {"object_id": raw, "raw": False}
        fallback_id = raw
    elif raw.startswith("export/"):
        payload = {"export_id": raw, "raw": False}
        fallback_id = raw[-12:]
    else:
        parsed = parse_target(raw)
        if parsed["mode"] != "sph":
            print("✗ TikHub V2 需要视频号短链（https://weixin.qq.com/sph/...）、纯数字 object_id 或 export/ 开头的 export_id")
            return None
        payload = {"share_url": parsed["share_url"], "raw": False}
        fallback_id = parsed["short_id"]

    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
        "User-Agent": UA,
    }
    try:
        res = post_json(TIKHUB_VIDEO_API, payload, headers, allowed_hosts=TIKHUB_API_HOSTS, timeout=60)
    except UrlRefused as e:
        print(f"✗ TikHub 接口地址未通过防御检查：{e}")
        return None
    except ApiHttpError as e:
        print(f"✗ TikHub 接口返回 HTTP {e.code}（请检查 TIKHUB_API_KEY 余额或参数）")
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
        print(f"✗ TikHub 接口网络/响应异常：{type(e).__name__}")
        return None

    data = res.get("data")
    if not isinstance(data, dict):
        print(f"✗ TikHub 未返回有效 data（code={res.get('code')}）")
        return None

    # raw=False 精简结构：data.media 为单对象（或兼容列表）；raw=True 兜底：objects[0].objectDesc.media[0]
    media = data.get("media")
    if isinstance(media, list):
        media = media[0] if media else {}
    if not isinstance(media, dict) or not (media.get("full_url") or media.get("url")):
        objs = data.get("objects")
        if isinstance(objs, list) and objs and isinstance(objs[0], dict):
            desc_obj = objs[0].get("objectDesc") or {}
            m_list = desc_obj.get("media") or []
            if isinstance(m_list, list) and m_list and isinstance(m_list[0], dict):
                media = m_list[0]
                data = {
                    "id": str(objs[0].get("id") or fallback_id),
                    "title": desc_obj.get("description") or "",
                    "nickname": objs[0].get("nickname") or "",
                }
    if not isinstance(media, dict):
        print("✗ TikHub 响应缺少 media 对象")
        return None

    video_url = (media.get("full_url")
                 or ((media.get("url") or "") + (media.get("url_token") or media.get("urlToken") or "")))
    decode_key = str(media.get("decode_key") or media.get("decodeKey") or "").strip()
    if not video_url:
        print("✗ TikHub 未返回视频下载地址（可能为纯图集或作品不可访问）")
        return None

    return {
        "video_url": upgrade_official_media_https(video_url),
        "decode_key": decode_key,
        "title": str(data.get("title") or data.get("description") or fallback_id),
        "id": str(data.get("id") or fallback_id),
        "author": str(data.get("nickname") or ""),
    }


# --------------------------------------------------------------------------- 媒体下载与落盘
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


def _download_stream_to_file(video: str, desc: str, suffix_id: str, allow: list,
                             out_dir: str | None = None, decode_key: str = "") -> int:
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

    target_dir = os.path.expanduser(out_dir) if out_dir else DOWNLOAD_DIR
    os.makedirs(target_dir, exist_ok=True)
    short_tag = str(suffix_id)[-8:] if suffix_id else "video"
    base = sanitize_filename(str(desc)) + f"_{short_tag}"
    out = os.path.join(target_dir, base + ".mp4")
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

    # 若携带 decode_key 且下载文件非明文 MP4，使用 ISAAC64 解密前 128KB
    if decode_key and decode_key != "0":
        with open(part, "rb") as f:
            probe = f.read(16)
        if not is_mp4_header(probe):
            print("检测到视频号加密流，正在使用 decode_key 本地解密前 128KB…")
            try:
                ok_mp4 = decrypt_wechat_file(part, part, decode_key)
            except Exception as e:
                print(f"✗ 本地解密异常（{type(e).__name__}: {e}），已丢弃临时文件")
                _drop(part)
                return 1
            if not ok_mp4:
                print("✗ 解密后未检测到 MP4 ftyp 文件头（decode_key 可能不匹配或文件损坏），已丢弃")
                _drop(part)
                return 1
            print("✓ 本地解密校验通过（MP4 ftyp 签名有效）")

    if os.path.exists(out):
        print(f"⚠ 已有同名文件，保留旧文件：{out}（本次存 {base}_new.mp4）")
        out = os.path.join(target_dir, base + "_new.mp4")
    os.replace(part, out)
    print(f"✓ 完成：{out}（{os.path.getsize(out) / 1048576:.1f} MB）")
    return 0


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


def cmd_download(share_text: str, allow: list, out_dir: str | None = None) -> int:
    got = resolve_media(share_text)
    if got is None:
        return 1
    video, desc, eid = got
    return _download_stream_to_file(video, desc, eid, allow, out_dir=out_dir)


def cmd_tikhub(target_text: str, allow: list, resolve_only: bool = False, out_dir: str | None = None) -> int:
    info = resolve_tikhub(target_text)
    if info is None:
        return 1
    video = info["video_url"]
    if resolve_only:
        try:
            host = parse_https_url(video)
            addrs = assert_public_host(host)
        except UrlRefused as e:
            print(f"✗ TikHub 返回的视频地址未通过检查：{e}")
            return 1
        enc_flag = "加密（有 decode_key）" if info["decode_key"] and info["decode_key"] != "0" else "明文"
        print(f"✓ 作者：{info['author'] or '（空）'} | object_id：{info['id']}")
        print(f"✓ 描述：{info['title'][:80]}")
        print(f"✓ 视频主机：{host}（公网解析 {', '.join(addrs[:4])}）| 流状态：{enc_flag}——未下载")
        return 0
    return _download_stream_to_file(
        video, info["title"], info["id"], allow,
        out_dir=out_dir, decode_key=info["decode_key"],
    )


def cmd_decrypt(argv: list) -> int:
    if len(argv) != 3:
        print("用法: python3 %s decrypt <enc.mp4> <out.mp4> <decode_key>" % sys.argv[0])
        return 2
    src, dst, key = argv
    if not os.path.isfile(src):
        print(f"✗ 输入文件不存在：{src}")
        return 1
    try:
        ok = decrypt_wechat_file(src, dst, key)
    except Exception as e:
        print(f"✗ 解密失败：{e}")
        return 1
    if not ok:
        print("⚠ 解密已完成，但文件头偏移 4 处未检测到 MP4 ftyp 签名（请核对 decode_key）")
        return 1
    print(f"✓ 解密完成：{dst}（MP4 ftyp 签名有效）")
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
    strict_host = False
    out_dir = None
    allow = [x for x in os.environ.get("SHIPINHAO_MEDIA_HOSTS", "").split(",") if x.strip()]
    rest = []
    i = 0
    while i < len(args):
        if args[i] == "--allow-host" and i + 1 < len(args):
            allow.append(args[i + 1])
            i += 2
            continue
        if args[i] == "--out-dir" and i + 1 < len(args):
            out_dir = args[i + 1]
            i += 2
            continue
        if args[i] == "--strict-host":
            strict_host = True
            i += 1
            continue
        rest.append(args[i])
        i += 1
    if not strict_host:
        allow = list(DEFAULT_MEDIA_HOSTS) + allow
    args = rest
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if args[0] == "login":
        return cmd_login()
    if args[0] == "status":
        return cmd_status()
    if args[0] == "meta":
        as_json = "--json" in args[1:]
        text = " ".join(a for a in args[1:] if a != "--json")
        return cmd_meta(text, as_json=as_json)
    if args[0] == "browser-js":
        print(build_browser_eval_js(" ".join(args[1:])))
        return 0
    if args[0] == "resolve":
        return cmd_resolve(" ".join(args[1:]))
    if args[0] == "tikhub":
        resolve_only = "--resolve" in args[1:]
        text = " ".join(a for a in args[1:] if a != "--resolve")
        return cmd_tikhub(text, allow, resolve_only=resolve_only, out_dir=out_dir)
    if args[0] == "decrypt":
        return cmd_decrypt(args[1:])
    if args[0] == "check-url":
        return cmd_check_url(args[1:])
    return cmd_download(" ".join(args), allow, out_dir=out_dir)


if __name__ == "__main__":
    sys.exit(main())
