#!/usr/bin/env python3
"""shipinhao-yuanbao.py 地址防御的隔离桩测试：零网络、零文件写入。

运行：python3 -I -B laohan-xiazai/tests/test_shipinhao_url_guard.py
所有解析都注入桩 resolver；OPENER 换成记录器，断言「拒绝即不发请求」。
"""
import importlib.util
import os
import socket
import sys
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "shipinhao-yuanbao.py"


def load():
    spec = importlib.util.spec_from_file_location("shipinhao_guard", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Recorder:
    def __init__(self):
        self.opened = []

    def open(self, req, timeout=None):
        self.opened.append(req.full_url)
        raise AssertionError("不应发请求: " + req.full_url)


def resolver(mapping):
    def _getaddrinfo(host, port, type=0):
        if isinstance(mapping, Exception):
            raise mapping
        return [(socket.AF_UNSPEC, socket.SOCK_STREAM, 0, "", (a, port)) for a in mapping]
    return _getaddrinfo


class GuardTest(unittest.TestCase):
    def setUp(self):
        self.mod = load()
        self.rec = Recorder()
        self.mod.OPENER = self.rec
        # 保险：任何真实解析都视为测试失败
        self.mod.socket.getaddrinfo = resolver(AssertionError("测试内不得真实解析"))

    # ---- 纯解析 ----
    def test_parse_accepts_https_dns_host(self):
        m = self.mod
        self.assertEqual(m.parse_https_url("https://Finder.Example.com./a.mp4?x=1#f"), "finder.example.com")
        self.assertEqual(m.parse_https_url("https://a.b:443/x"), "a.b")

    def test_parse_rejects(self):
        bad = [
            "http://finder.example.com/x", "file:///etc/passwd", "gopher://127.1:3000",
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

    def test_resolve_failure_rejects(self):
        with self.assertRaises(self.mod.UrlRefused):
            self.mod.assert_public_host("nx.invalid", resolver(socket.gaierror(8, "nodename")))

    def test_hex_literal_resolves_private_and_is_rejected(self):
        # 0x7f.1 是 127.0.0.1 的十六进制写法：纯解析放行，解析检查必须拒绝
        m = self.mod
        self.assertEqual(m.parse_https_url("https://0x7f.1/x"), "0x7f.1")
        with self.assertRaises(self.mod.UrlRefused):
            m.assert_public_host("0x7f.1", resolver(["127.0.0.1"]))

    # ---- 接口请求：固定主机 ----
    def test_post_json_only_pinned_hosts(self):
        m = self.mod
        bad = ["https://evil.example/api", "http://yuanbao.tencent.com/api/weixin/get_parse_result",
               "https://yuanbao.tencent.com.evil.example/api", "https://evil-yuanbao.tencent.com/api",
               "https://channels.weixin.qq.com@evil.example/x", "file:///etc/passwd"]
        for url in bad:
            with self.subTest(url=url):
                with self.assertRaises(m.UrlRefused):
                    m.post_json(url, {}, {})
        self.assertEqual(self.rec.opened, [])

    def test_post_json_non_public_resolution_sends_nothing(self):
        m = self.mod
        m.socket.getaddrinfo = resolver(["127.0.0.1"])
        with self.assertRaises(m.UrlRefused):
            m.post_json(m.YUANBAO_PARSE, {}, {})
        self.assertEqual(self.rec.opened, [])

    def test_post_json_pinned_public_reaches_opener_once(self):
        m = self.mod
        m.socket.getaddrinfo = resolver(["8.8.8.8"])

        class Ok(Recorder):
            def open(self, req, timeout=None):
                self.opened.append(req.full_url)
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
        self.assertEqual(ok.opened, [m.FEED_API])

    # ---- 下载入口与重定向 ----
    def test_open_media_refused_without_request(self):
        m = self.mod
        for url in ["https://127.0.0.1/x.mp4", "http://finder.example.com/x", "gopher://127.1:3000"]:
            with self.subTest(url=url):
                with self.assertRaises(m.UrlRefused):
                    m.open_media(url)
        m.socket.getaddrinfo = resolver(["10.0.0.5"])
        with self.assertRaises(m.UrlRefused):
            m.open_media("https://finder.example.com/x.mp4")
        self.assertEqual(self.rec.opened, [])

    def test_redirect_is_refused(self):
        with self.assertRaises(self.mod.RefusedRedirect):
            self.mod._NoRedirect().redirect_request(None, None, 302, "Found", {}, "https://other.example/x")

    def test_opener_has_no_proxy_and_no_plain_handlers(self):
        kinds = [type(h).__name__ for h in self.mod._build_opener().handlers]
        for absent in ("HTTPHandler", "FileHandler", "FTPHandler", "DataHandler", "HTTPRedirectHandler"):
            self.assertNotIn(absent, kinds)
        self.assertIn("HTTPSHandler", kinds)
        self.assertIn("_NoRedirect", kinds)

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

    # ---- 命令行入口（零网络） ----
    def test_check_url_cli(self):
        m = self.mod
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/a"]), 0)
        self.assertEqual(m.cmd_check_url(["gopher://127.1:3000"]), 1)
        self.assertEqual(m.cmd_check_url(["https://127.0.0.1/x", "--resolve"]), 1)
        m.socket.getaddrinfo = resolver(["192.168.1.1"])
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/x", "--resolve"]), 1)
        m.socket.getaddrinfo = resolver(["8.8.8.8"])
        self.assertEqual(m.cmd_check_url(["https://finder.example.com/x", "--resolve"]), 0)
        self.assertEqual(m.cmd_check_url([]), 2)
        self.assertEqual(self.rec.opened, [])

    def test_download_without_permission_writes_nothing(self):
        m = self.mod
        m.resolve_media = lambda text: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
        m.DOWNLOAD_DIR = "/nonexistent-guard-test-dir"
        m.socket.getaddrinfo = resolver(["8.8.8.8"])
        self.assertEqual(m.cmd_download("分享文本", []), 3)
        self.assertFalse(os.path.exists("/nonexistent-guard-test-dir"))
        self.assertEqual(self.rec.opened, [])

    def test_download_refused_address_writes_nothing(self):
        m = self.mod
        m.resolve_media = lambda text: ("https://finder.example.com/v.mp4", "描述", "12345678abcdef90")
        m.DOWNLOAD_DIR = "/nonexistent-guard-test-dir"
        m.socket.getaddrinfo = resolver(["10.0.0.5"])
        self.assertEqual(m.cmd_download("分享文本", ["finder.example.com"]), 1)
        self.assertFalse(os.path.exists("/nonexistent-guard-test-dir"))
        self.assertEqual(self.rec.opened, [])

    def test_share_url_needs_weixin_host(self):
        m = self.mod
        self.assertTrue(m.extract_share_url("看这个 https://weixin.qq.com/sph/ABC123").endswith("ABC123"))
        self.assertTrue(m.extract_share_url("https://channels.weixin.qq.com/finder-preview/pages/feed?x=1").startswith("https://channels.weixin"))
        with self.assertRaises(SystemExit):
            m.extract_share_url("https://evil.example/weixin.qq.com/sph/ABC123")
        with self.assertRaises(SystemExit):
            m.extract_share_url("https://weixin.qq.com.evil.example/sph/ABC123")


if __name__ == "__main__":
    sys.exit(unittest.main(verbosity=2, exit=False).result.wasSuccessful() is True and 0 or 1)
