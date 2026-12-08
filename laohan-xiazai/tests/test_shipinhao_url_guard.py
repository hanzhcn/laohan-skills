#!/usr/bin/env python3
"""shipinhao-yuanbao.py 出站地址防御的隔离桩测试：零网络、零真实 socket、不写用户目录。

运行：python3 -I -B laohan-xiazai/tests/test_shipinhao_url_guard.py
所有解析都注入桩 resolver 并计数；建连接入口换成记录器，断言「拒绝即不建连接」。
正例走生产 opener 与标准 http.client：假传输层记录「连到哪个地址、TLS 用哪个主机名、请求头」。
"""
import contextlib
import importlib.util
import io
import os
import socket
import ssl
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "shipinhao-yuanbao.py"
SIGNED = "https://cdn.example/v.mp4?token=SIGNED-SECRET-9f&eid=77"


def load():
    spec = importlib.util.spec_from_file_location("shipinhao_guard", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Recorder:
    """替身 opener：记下请求绑定的地址；拒绝类用例里到达这里即测试失败。"""

    def __init__(self):
        self.opened = []

    def open(self, req, timeout=None):
        self.opened.append((req.host, tuple(getattr(req, "pinned_addrs", None) or ()), req.full_url))
        raise AssertionError("不应发请求: " + req.full_url)


class FakeSocket:
    """假传输层：收请求头，回放预设响应。"""

    def __init__(self, response):
        self._buf = response
        self.sent = b""

    def sendall(self, data):
        self.sent += data

    def makefile(self, mode="rb"):
        return io.BytesIO(self._buf)

    def setsockopt(self, *a):
        pass

    def settimeout(self, t):
        pass

    def close(self):
        pass


class FakeContext:
    """记录 TLS 握手用的主机名（生产代码把它作为 server_hostname 传给 wrap_socket）。"""

    def __init__(self):
        self.sni = []
        self.verify_mode = ssl.CERT_REQUIRED
        self.check_hostname = True

    def wrap_socket(self, sock, server_hostname=None):
        self.sni.append(server_hostname)
        return sock


def resolver(mapping):
    def _getaddrinfo(host, port, type=0):
        if isinstance(mapping, Exception):
            raise mapping
        return [(socket.AF_UNSPEC, socket.SOCK_STREAM, 0, "", (a, port)) for a in mapping]
    return _getaddrinfo


class GuardTest(unittest.TestCase):
    def setUp(self):
        self.mod = m = load()
        self.sock_made = []   # 真实 socket 构造记录（必须保持为空）
        self.tcp = []         # 建连接入口收到的 (主机, 已验证地址)
        self.dns = 0          # 解析次数
        self.map = ["8.8.8.8"]
        self.last_sock = None
        self.ctx = FakeContext()
        self.rec = Recorder()
        m.OPENER = self.rec
        self._real_tcp = m._tcp_connect
        m._tcp_connect = self._tcp
        self._real_dns, m.socket.getaddrinfo = m.socket.getaddrinfo, self._getaddrinfo
        self._real_socket, m.socket.socket = m.socket.socket, self._no_socket
        self._real_ctx, m.ssl.create_default_context = m.ssl.create_default_context, lambda: self.ctx

    def tearDown(self):
        m = self.mod
        m.socket.getaddrinfo = self._real_dns
        m.socket.socket = self._real_socket
        m.ssl.create_default_context = self._real_ctx

    # ---- 桩与记录器 ----
    def _getaddrinfo(self, host, port, type=0):
        self.dns += 1
        return [(socket.AF_UNSPEC, socket.SOCK_STREAM, 0, "", (a, port)) for a in self.map]

    def _tcp(self, host, addrs, timeout):
        self.tcp.append((host, list(addrs)))
        self.last_sock = FakeSocket(self.response)
        return self.last_sock

    def _no_socket(self, *a, **k):
        self.sock_made.append(a)
        raise AssertionError("测试内不得构造真实 socket")

    def wire(self, response):
        """生产 opener + 假 TLS 上下文 + 假传输层。"""
        self.response = response
        self.mod.OPENER = self.mod._build_opener()

    def assert_no_connection(self):
        self.assertEqual(self.tcp, [])
        self.assertEqual(self.sock_made, [])

    # ---- 纯解析 ----
    def test_tcp_connector_selects_family_and_uses_only_supplied_addresses(self):
        calls = []
        class StubSocket:
            def __init__(self, family, kind):
                self.family = family
                calls.append(("socket", family, kind))

            def settimeout(self, timeout):
                calls.append(("timeout", timeout))

            def connect(self, target):
                calls.append(("connect", target))
                if self.family == socket.AF_INET6:
                    raise OSError("unavailable test interface")

            def close(self):
                calls.append(("close", self.family))

        self.mod.socket.socket = StubSocket
        connected = self._real_tcp("media.example", ["2001:db8::1", "192.0.2.1"], 4)
        self.assertEqual(connected.family, socket.AF_INET)
        self.assertEqual(calls, [
            ("socket", socket.AF_INET6, socket.SOCK_STREAM),
            ("timeout", 4), ("connect", ("2001:db8::1", 443, 0, 0)), ("close", socket.AF_INET6),
            ("socket", socket.AF_INET, socket.SOCK_STREAM),
            ("timeout", 4), ("connect", ("192.0.2.1", 443)),
        ])
        self.assertEqual(self.dns, 0)

    def test_parse_accepts_https_dns_host(self):
        m = self.mod
        self.assertEqual(m.parse_https_url("https://Finder.Example.com./a.mp4?x=1#f"), "finder.example.com")
        self.assertEqual(m.parse_https_url("https://a.b:443/x"), "a.b")

    def test_parse_rejects(self):
        bad = [
            "http://finder.example.com/x", "file:///not-a-media-file.mp4", "gopher://example.invalid/media",
            "ftp://finder.example.com/x", "//finder.example.com/x", "https:///x",
            "https://127.0.0.1/x.mp4", "https://2130706433/x", "https://[::1]/x",
            "https://user:pw@finder.example.com/x", "https://finder.example.com:8443/x",
            "https://finder.example.com:bad/x", "https://finder..example.com/x",
            "https://finder.example.com\\@evil.example/x", "https://finder.example.com/ a",
            "", "https://finder.example.com/\n", "https://[::ffff:127.0.0.1]/x",
        ]
        for url in bad:
            with self.subTest(url=url):
                with self.assertRaises(self.mod.UrlRefused):
                    self.mod.parse_https_url(url)
        self.assert_no_connection()

    # ---- 解析为公网 ----
    def test_resolve_accepts_public_only(self):
        m = self.mod
        self.assertEqual(m.assert_public_host("finder.example.com", resolver(["8.8.8.8", "2606:4700::1111"])),
                         ["2606:4700::1111", "8.8.8.8"])

    def test_resolve_rejects_non_public(self):
        m = self.mod
        cases = [
            ["127.0.0.1"], ["10.0.0.5"], ["172.16.0.1"], ["192.168.1.1"], ["169.254.169.254"],
            ["100.64.0.1"], ["0.0.0.0"], ["224.0.0.1"], ["240.0.0.1"], ["::1"], ["fe80::1"],
            ["fc00::1"], ["fd12::1"], ["ff02::1"], ["::"], ["::ffff:127.0.0.1"],
            ["::ffff:10.0.0.1"], ["2002:7f00:1::"],  # 6to4 包着 127.0.0.1
            ["8.8.8.8", "10.0.0.5"],  # 混合结果：含一条非公网即拒绝
            [],
        ]
        for addrs in cases:
            with self.subTest(addrs=addrs):
                with self.assertRaises(self.mod.UrlRefused):
                    m.assert_public_host("finder.example.com", resolver(addrs))
        self.assert_no_connection()

    def test_resolve_failure_rejects(self):
        with self.assertRaises(self.mod.UrlRefused):
            self.mod.assert_public_host("nx.invalid", resolver(socket.gaierror(8, "nodename")))
        self.assert_no_connection()

    def test_hex_literal_resolves_private_and_is_rejected(self):
        # 0x7f.1 是 127.0.0.1 的十六进制写法：纯解析放行，解析检查必须拒绝
        m = self.mod
        self.assertEqual(m.parse_https_url("https://0x7f.1/x"), "0x7f.1")
        with self.assertRaises(self.mod.UrlRefused):
            m.assert_public_host("0x7f.1", resolver(["127.0.0.1"]))
        self.assert_no_connection()

    # ---- 接口请求：固定主机 ----
    def test_post_json_only_pinned_hosts(self):
        m = self.mod
        bad = ["https://evil.example/api", "http://yuanbao.tencent.com/api/weixin/get_parse_result",
               "https://yuanbao.tencent.com.evil.example/api", "https://evil-yuanbao.tencent.com/api",
               "https://channels.weixin.qq.com@evil.example/x", "file:///not-a-media-file.mp4"]
        for url in bad:
            with self.subTest(url=url):
                with self.assertRaises(m.UrlRefused):
                    m.post_json(url, {}, {})
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_post_json_non_public_resolution_sends_nothing(self):
        m = self.mod
        self.map = ["127.0.0.1"]
        with self.assertRaises(m.UrlRefused):
            m.post_json(m.YUANBAO_PARSE, {}, {})
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_post_json_pinned_public_reaches_opener_once(self):
        m = self.mod

        class Ok(Recorder):
            def open(self, req, timeout=None):
                self.opened.append((req.host, tuple(req.pinned_addrs), req.full_url))
                class R:
                    def __enter__(s):
                        return s

                    def __exit__(s, *a):
                        return False

                    def read(s):
                        return b'{"data": {"ok": 1}}'
                return R()
        ok = Ok()
        m.OPENER = ok
        self.assertEqual(m.post_json(m.FEED_API, {"a": 1}, {}), {"data": {"ok": 1}})
        self.assertEqual(ok.opened, [("channels.weixin.qq.com", ("8.8.8.8",), m.FEED_API)])
        self.assert_no_connection()

    def test_post_json_connects_same_validated_addresses(self):
        m = self.mod
        self.wire(b'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 22'
                  b'\r\nConnection: close\r\n\r\n{"data": {"ok": 1}}   ')
        self.assertEqual(m.post_json(m.FEED_API, {"a": 1}, {}), {"data": {"ok": 1}})
        self.assertEqual(self.dns, 1)
        self.assertEqual(self.tcp, [("channels.weixin.qq.com", ["8.8.8.8"])])
        self.assertEqual(self.ctx.sni, ["channels.weixin.qq.com"])
        self.assertIn("Host: channels.weixin.qq.com", self.last_sock.sent.decode())
        self.assertEqual(self.sock_made, [])

    # ---- 下载入口与重定向 ----
    def test_open_media_refused_without_request(self):
        m = self.mod
        for url in ["https://127.0.0.1/x.mp4", "http://finder.example.com/x", "gopher://example.invalid/media"]:
            with self.subTest(url=url):
                with self.assertRaises(m.UrlRefused):
                    m.open_media(url)
        self.map = ["10.0.0.5"]
        with self.assertRaises(m.UrlRefused):
            m.open_media("https://finder.example.com/x.mp4")
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_media_connects_same_validated_addresses_with_original_tls_host(self):
        """正例：普通 https 原主机放行；连接桩收到的就是那一次验证过的地址，TLS 主机名仍是原主机。"""
        m = self.mod
        self.map = ["8.8.8.8", "2606:4700::1111"]
        self.wire(b"HTTP/1.1 200 OK\r\nContent-Type: video/mp4\r\nContent-Length: 5"
                  b"\r\nConnection: close\r\n\r\nhello")
        with m.open_media("https://finder.example.com/v.mp4?token=SIGNED") as resp:
            self.assertEqual(resp.read(), b"hello")
        self.assertEqual(self.dns, 1)   # 只解析一次：连接前没有第二次 DNS
        self.assertEqual(self.tcp, [("finder.example.com", ["2606:4700::1111", "8.8.8.8"])])  # 与验证结果是同一份（已排序）
        self.assertEqual(self.ctx.sni, ["finder.example.com"])
        self.assertIn("Host: finder.example.com", self.last_sock.sent.decode())
        self.assertEqual(self.sock_made, [])

    def test_download_end_to_end_uses_one_resolution(self):
        """下载全程只解析一次；同一次解析之后答案再变也影响不到连接。"""
        m = self.mod
        body = b"\x00" * 20000
        self.wire(b"HTTP/1.1 200 OK\r\nContent-Type: video/mp4\r\nContent-Length: %d"
                  b"\r\nConnection: close\r\n\r\n" % len(body) + body)
        m.resolve_media = lambda text: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
        with tempfile.TemporaryDirectory() as d:
            m.DOWNLOAD_DIR = d
            with contextlib.redirect_stdout(io.StringIO()):
                rc = m.cmd_download("分享文本", ["finder.example.com"])
            final = sorted(Path(d).iterdir())
            self.assertEqual([p.name for p in final], ["描述_abcdef90.mp4"])
            self.assertEqual(final[0].stat().st_size, 20000)
        self.assertEqual(rc, 0)
        self.assertEqual(self.dns, 1)
        self.assertEqual(self.tcp, [("finder.example.com", ["8.8.8.8"])])
        self.assertEqual(self.ctx.sni, ["finder.example.com"])
        self.assertEqual(self.sock_made, [])

    def test_unbound_request_is_never_connected(self):
        m = self.mod
        self.wire(b"")
        req = urllib.request.Request("https://finder.example.com/v.mp4")
        with self.assertRaises(m.UrlRefused):
            m.OPENER.open(req, timeout=5)
        self.assert_no_connection()

    def test_redirect_is_refused(self):
        with self.assertRaises(self.mod.RefusedRedirect) as cm:
            self.mod._NoRedirect().redirect_request(None, None, 302, "Found", {}, SIGNED)
        self.assertEqual(str(cm.exception), "HTTP 302")
        self.assertEqual(cm.exception.code, 302)

    def test_redirect_reports_status_code_only(self):
        """重定向只给状态码：目标地址、响应头都不进异常和命令行输出。"""
        m = self.mod
        self.wire(("HTTP/1.1 302 Found\r\nLocation: %s\r\nContent-Length: 0"
                   "\r\nX-Request-Id: meta-9\r\n\r\n" % SIGNED).encode())
        with self.assertRaises(m.RefusedRedirect) as cm:
            m.open_media("https://finder.example.com/v.mp4")
        self.assertEqual(str(cm.exception), "HTTP 302")
        with self.assertRaises(m.UrlRefused) as cm:
            m.post_json(m.YUANBAO_PARSE, {}, {})
        text = str(cm.exception)
        self.assertEqual(self.tcp, [("finder.example.com", ["8.8.8.8"]), ("yuanbao.tencent.com", ["8.8.8.8"])])
        with tempfile.TemporaryDirectory() as d:
            m.DOWNLOAD_DIR = d
            m.resolve_media = lambda t: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(m.cmd_download("分享文本", ["finder.example.com"]), 1)
            self.assertEqual(os.listdir(d), [])   # .part 不残留
        for leaked in ("SIGNED-SECRET-9f", "eid=77", "cdn.example", "meta-9", "http"):
            self.assertNotIn(leaked, text + out.getvalue())
        self.assertIn("HTTP 302", text)
        self.assertIn("HTTP 302", out.getvalue())

    def test_http_error_keeps_code_only(self):
        m = self.mod
        self.wire(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nX-Request-Id: meta-9\r\n\r\n")
        with self.assertRaises(m.ApiHttpError) as cm:
            m.post_json(m.YUANBAO_PARSE, {}, {})
        self.assertEqual(cm.exception.code, 404)
        self.assertNotIn("meta-9", repr(cm.exception))

    def test_opener_has_no_proxy_and_no_plain_handlers(self):
        handlers = self.mod._build_opener().handlers
        kinds = [type(h).__name__ for h in handlers]
        for absent in ("HTTPHandler", "FileHandler", "FTPHandler", "DataHandler", "HTTPRedirectHandler", "HTTPSHandler"):
            self.assertNotIn(absent, kinds)
        self.assertIn("_PinnedHTTPSHandler", kinds)
        self.assertIn("_NoRedirect", kinds)
        self.assertTrue(any(isinstance(h, urllib.request.HTTPSHandler) for h in handlers))

    def test_production_tls_context_verifies_hostname(self):
        ctx = self._real_ctx()
        self.assertTrue(ctx.check_hostname)
        self.assertEqual(ctx.verify_mode, ssl.CERT_REQUIRED)

    # ---- 显式主机许可 ----
    def test_host_allowed(self):
        m = self.mod
        allow = ["finder.example.com", "*.cdn.example.net", "video.qq.com."]
        self.assertTrue(m.host_allowed("finder.example.com", allow))
        self.assertTrue(m.host_allowed("a.finder.example.com", allow))
        self.assertTrue(m.host_allowed("x.cdn.example.net", allow))
        self.assertTrue(m.host_allowed("cdn.example.net", allow))
        self.assertTrue(m.host_allowed("video.qq.com", allow))
        self.assertFalse(m.host_allowed("evilfinder.example.com", allow))
        self.assertFalse(m.host_allowed("finder.example.com.evil.example", allow))
        self.assertFalse(m.host_allowed("notexample.net", allow))
        self.assertFalse(m.host_allowed("finder.example.com", []))
        self.assert_no_connection()

    # ---- 命令行入口（零网络） ----
    def test_check_url_cli(self):
        m = self.mod
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/a"]), 0)
        self.assertEqual(m.cmd_check_url(["gopher://example.invalid/media"]), 1)
        self.assertEqual(m.cmd_check_url(["https://127.0.0.1/x", "--resolve"]), 1)
        self.map = ["192.168.1.1"]
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/x", "--resolve"]), 1)
        self.map = ["8.8.8.8"]
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/x", "--resolve"]), 0)
        self.assertEqual(m.cmd_check_url([]), 2)
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_download_without_permission_writes_nothing(self):
        m = self.mod
        m.resolve_media = lambda text: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
        m.DOWNLOAD_DIR = "/nonexistent-guard-test-dir"
        self.assertEqual(m.cmd_download("分享文本", []), 3)
        self.assertFalse(os.path.exists("/nonexistent-guard-test-dir"))
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_download_refused_address_writes_nothing(self):
        m = self.mod
        m.resolve_media = lambda text: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
        m.DOWNLOAD_DIR = "/nonexistent-guard-test-dir"
        self.map = ["10.0.0.5"]
        self.assertEqual(m.cmd_download("分享文本", ["finder.example.com"]), 1)
        self.assertFalse(os.path.exists("/nonexistent-guard-test-dir"))
        self.assertEqual(self.rec.opened, [])
        self.assert_no_connection()

    def test_share_url_needs_weixin_host(self):
        m = self.mod
        self.assertTrue(m.extract_share_url("看这个 https://weixin.qq.com/sph/ABC123").endswith("ABC123"))
        self.assertTrue(m.extract_share_url("https://channels.weixin.qq.com/finder-preview/pages/feed?x=1").startswith("https://channels.weixin"))
        with self.assertRaises(SystemExit):
            m.extract_share_url("https://evil.example/weixin.qq.com/sph/ABC123")
        with self.assertRaises(SystemExit):
            m.extract_share_url("https://weixin.qq.com.evil.example/sph/ABC123")


if __name__ == "__main__":
    sys.exit(0 if unittest.main(verbosity=2, exit=False).result.wasSuccessful() else 1)
