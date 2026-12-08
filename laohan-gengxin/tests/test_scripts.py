"""laohan-gengxin 脚本回归。

只用临时目录里的合成清单、桩命令和隔离 HOME，不联网、不改真实环境。
运行: python3 -I -B laohan-gengxin/tests/test_scripts.py
"""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = pathlib.Path(__file__).resolve().parents[1] / "scripts"
CHECK, DISCOVER = SCRIPTS / "check.sh", SCRIPTS / "discover.sh"


def run(script, *args, env=None):
    e = dict(os.environ)
    e.update(env or {})
    return subprocess.run(["bash", str(script), *args], capture_output=True, env=e, timeout=180, encoding="utf-8", errors="replace")


def executable(tmp, rel, body):
    p = pathlib.Path(tmp) / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text("#!/bin/bash\n" + body + "\n", encoding="utf-8")
    p.chmod(0o755)
    return p


class Check(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = self._tmp.name

    def check(self, items, raw=None):
        path = pathlib.Path(self.tmp) / "tools.json"
        if raw is None:
            path.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
        else:
            path.write_text(raw, encoding="utf-8")
        return run(CHECK, str(path))

    def one(self, installed_cmd, latest_cmd, **extra):
        p = self.check([dict({"id": 1, "name": "T", "check_cmd": installed_cmd, "latest_cmd": latest_cmd}, **extra)])
        self.assertEqual(p.returncode, 0, p.stderr)
        out = json.loads(p.stdout)
        self.assertEqual(len(out), 1)
        return out[0]

    def test_v_prefix_is_equal(self):
        r = self.one("printf 'v1.0.0'", "printf '1.0.0'")
        self.assertEqual((r["status"], r["installed"], r["latest"]), ("latest", "v1.0.0", "1.0.0"))

    def test_trailing_zero_is_equal(self):
        self.assertEqual(self.one("printf '1.2'", "printf 'v1.2.0'")["status"], "latest")

    def test_really_outdated(self):
        self.assertEqual(self.one("printf '1.0.0'", "printf '1.1.0'")["status"], "outdated")

    def test_installed_ahead_is_not_an_update(self):
        r = self.one("printf '2.0.0'", "printf '1.9.0'")
        self.assertEqual(r["status"], "ahead")

    def test_prerelease_order_is_undefined(self):
        r = self.one("printf '1.2.3-beta'", "printf '1.2.3'")
        self.assertEqual(r["status"], "incomparable")

    def test_latest_cmd_error(self):
        r = self.one("printf '1.0.0'", "echo 'upstream down' >&2; exit 1")
        self.assertEqual((r["status"], r["latest"]), ("check-failed", "unknown"))

    def test_check_cmd_error_with_text(self):
        r = self.one("echo 'error: not found'; exit 127", "printf '1.9.0'")
        self.assertEqual((r["status"], r["installed"]), ("check-failed", "unknown"))

    def test_pipeline_does_not_hide_check_error(self):
        r = self.one("false | cat", "printf '1.9.0'")
        self.assertEqual((r["status"], r["installed"]), ("check-failed", "unknown"))

    def test_explicit_catalog_absence(self):
        r = self.one("printf 'app-uninstalled'", "printf '1.9.0'")
        self.assertEqual((r["status"], r["installed"]), ("not-found", "not-found"))

    def test_non_version_is_not_ordered(self):
        for ordinary_text in ("snapshot20261208", "2026-12-08", "abcdef12"):
            with self.subTest(value=ordinary_text):
                self.assertEqual(self.one(f"printf '{ordinary_text}'", "printf '1.0.0'")["status"], "incomparable")

    def test_check_cmd_silent_error(self):
        stub = executable(self.tmp, "stubs/silent", "exit 127")
        r = self.one(f"{stub} --version", "printf '1.9.0'")
        self.assertEqual((r["status"], r["installed"]), ("check-failed", "unknown"))

    def test_command_missing_is_not_found(self):
        r = self.one("no-such-tool-xyz --version 2>/dev/null", "printf '1.9.0'")
        self.assertEqual((r["status"], r["installed"]), ("not-found", "not-found"))

    def test_empty_output_is_not_found(self):
        self.assertEqual(self.one("printf ''", "printf '1.9.0'")["status"], "not-found")

    def test_extra_fields_and_string_id_survive(self):
        p = self.check([{"id": "abc", "name": "带 “中文引号” 的工具", "check_cmd": "printf '1.0'", "latest_cmd": "printf '1.0'",
                         "pkg": "x", "deps": {"needs": ["a"]}, "unused": [1, 2]}])
        self.assertEqual(p.returncode, 0, p.stderr)
        out = json.loads(p.stdout)
        self.assertEqual((out[0]["id"], out[0]["name"], out[0]["status"]), ("abc", "带 “中文引号” 的工具", "latest"))

    def test_empty_list(self):
        p = self.check([])
        self.assertEqual((p.returncode, json.loads(p.stdout)), (0, []))

    def test_invalid_manifests_fail_explicitly(self):
        for raw in (None, "{not json", '{"id": 1}', '[{"id": 1, "name": "T"}]', '[{"id": true, "name": "T", "check_cmd": "true", "latest_cmd": "true"}]'):
            with self.subTest(raw=raw):
                p = self.check(None, raw) if raw else run(CHECK, str(pathlib.Path(self.tmp) / "nope.json"))
                self.assertEqual(p.returncode, 2)
                self.assertEqual(p.stdout, "")
                self.assertIn("清单无效", p.stderr)


class Discover(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = self._tmp.name
        self.home = pathlib.Path(self.tmp) / "home"
        self.home.mkdir()
        executable(self.tmp, "home/.local/bin/ordinary-tool", "exit 0")
        self.manifest = pathlib.Path(self.tmp) / "tools.json"
        self.manifest.write_text(json.dumps([{"id": 1, "name": "git", "pkg": "git"}]), encoding="utf-8")
        self.bin = pathlib.Path(self.tmp) / "bin"
        self.bin.mkdir()
        # PATH 里只放桩目录、一个 python3 链接和系统目录，避免落到本机真实的 npm/conda 等
        pybin = pathlib.Path(self.tmp) / "pybin"
        pybin.mkdir()
        (pybin / "python3").symlink_to(pathlib.Path(sys.executable).resolve())
        self.env = {"HOME": str(self.home), "PATH": f"{self.bin}:{pybin}:/usr/bin:/bin"}

    def stub(self, name, body):
        executable(self.tmp, f"bin/{name}", body)

    def good(self, *names):
        data = {
            "npm": """printf '{"dependencies":{"a":{"version":"1.0.0"}}}'""",
            "brew": """case "$*" in
  'list --formula --versions') printf 'git 2.1.0\\n' ;;
  'list --formula') printf 'git\\n' ;;
  'leaves') printf 'git\\n' ;;
  'list --cask --versions') printf 'foo 1.0\\n' ;;
esac""",
            "pip3": """if [ "$1" = show ]; then printf 'Name: B\\nRequired-by: X\\n'; else printf '[{"name":"B","version":"2.0"}]'; fi""",
            "uv": "printf 'c v3.0.0\\n'",
            "conda": """printf '[{"name":"d","version":"4.0"}]'""",
        }
        for n in names:
            self.stub(n, data[n])

    def discover(self):
        p = run(DISCOVER, str(self.manifest), env=self.env)
        self.assertIn("来源状态:", p.stdout, p.stderr)
        return p

    def state(self, p, src):
        line = next(line for line in p.stdout.splitlines() if line.startswith("来源状态: "))
        fields = line.split(": ", 1)[1].split(" | ")
        return next(field.split("=", 1)[1].split("（")[0] for field in fields if field.startswith(f"{src}="))

    def test_all_sources_succeed(self):
        self.good("npm", "brew", "pip3", "uv", "conda")
        p = self.discover()
        self.assertEqual(p.returncode, 0, p.stderr)
        for src in ("npm", "brew", "cask", "pip", "uv", "conda", "local"):
            self.assertEqual(self.state(p, src), "ok", p.stdout)
        self.assertIn("[npm] a 1.0.0", p.stdout)
        self.assertIn("[conda] d 4.0", p.stdout)
        self.assertNotIn("[pip] b 2.0", p.stdout)  # pip show 证实已有依赖
        self.assertNotIn("[brew] git", p.stdout)
        self.assertNotIn("NameError", p.stderr)
        stats = next(l for l in p.stdout.splitlines() if l.startswith("统计:"))
        self.assertIn("tools.json=1", stats)

    def test_no_conda_is_skipped(self):
        self.good("npm", "brew", "pip3", "uv")
        p = self.discover()
        self.assertEqual((p.returncode, self.state(p, "conda")), (0, "skipped"))

    def test_empty_conda_list(self):
        self.good("npm", "brew", "pip3", "uv")
        self.stub("conda", "printf '[]'")
        p = self.discover()
        self.assertEqual((p.returncode, self.state(p, "conda")), (0, "ok"), p.stderr)

    def test_no_brew_or_uv_lists_cask_files_as_separate_source(self):
        self.good("npm", "pip3", "conda")
        executable(self.tmp, "home/Library/Casks/x.rb", "")
        p = self.discover()
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertEqual((self.state(p, "brew"), self.state(p, "cask"), self.state(p, "uv")), ("skipped", "skipped", "skipped"))
        self.assertEqual(self.state(p, "cask-file"), "ok")
        self.assertIn("不是 brew 查询结果", p.stdout)
        self.assertIn("[cask-file] x unknown", p.stdout)
        self.assertNotIn("[cask] x", p.stdout)

    def test_partial_command_keeps_other_results(self):
        self.good("brew", "pip3", "uv", "conda")
        self.stub("npm", """printf '{"dependencies":{"a":{"version":"1.0.0"}}}'; exit 1""")
        p = self.discover()
        self.assertEqual(p.returncode, 3, p.stderr)
        self.assertEqual(self.state(p, "npm"), "partial")
        self.assertIn("[npm] a 1.0.0", p.stdout)
        self.assertIn("[conda] d 4.0", p.stdout)
        self.assertIn("退出码 3", p.stdout)

    def test_partial_pip_dependency_detection_retains_known_tools(self):
        self.good("npm", "brew", "uv", "conda")
        self.stub("pip3", """if [ "$1" = show ]; then printf 'Name: B\\nRequired-by: X\\n'; exit 1; fi
printf '[{"name":"B","version":"2.0"},{"name":"other-tool","version":"1.0"}]'""")
        p = self.discover()
        self.assertEqual((p.returncode, self.state(p, "pip")), (3, "partial"), p.stdout)
        self.assertIn("[pip] other-tool 1.0", p.stdout)
        self.assertNotIn("[pip] b 2.0", p.stdout)

    def test_failed_collector_is_labelled(self):
        self.good("npm", "brew", "pip3", "uv")
        self.stub("conda", "exit 1")
        p = self.discover()
        self.assertEqual((p.returncode, self.state(p, "conda")), (3, "failed"))
        self.assertIn("[npm] a 1.0.0", p.stdout)

    def test_local_observation_during_collector_failure_is_incomplete(self):
        for n in ("npm", "brew", "pip3", "uv", "conda"):
            self.stub(n, "exit 127")
        p = self.discover()
        self.assertEqual(p.returncode, 3, p.stderr)
        self.assertIn("[local] ordinary-tool", p.stdout)
        self.assertNotIn("== 无遗漏", p.stdout)
        for src in ("npm", "brew", "cask", "pip", "uv", "conda"):
            self.assertIn(self.state(p, src), ("failed", "partial"), p.stdout)

    def test_invalid_manifest(self):
        self.assertEqual(run(DISCOVER, str(pathlib.Path(self.tmp) / "nope.json"), env=self.env).returncode, 2)
        for raw in ("{bad", "[{}]"):
            self.manifest.write_text(raw, encoding="utf-8")
            p = run(DISCOVER, str(self.manifest), env=self.env)
            self.assertEqual(p.returncode, 2, p.stderr)
            self.assertIn("清单无效", p.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
