import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "pingfen.py"


def run_cli(*args):
    return subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True,
        text=True,
    )


def make_snapshot(path: Path):
    works = [
        (1000, 5, 2, 60.0, 20),
        (2000, 12, 5, 55.0, 40),
        (3000, 25, 10, 50.0, 70),
        (5000, 40, 18, 45.0, 120),
        (8000, 80, 30, 40.0, 200),
        (12000, 150, 50, 35.0, 350),
        (20000, 300, 90, 30.0, 600),
        (40000, 700, 180, 25.0, 1200),
    ]
    rows = []
    for idx, (plays, shares, comments, bounce, likes) in enumerate(works, start=1):
        rows.append({
            "published_at_cst": f"2026-12-0{idx} 18:00",
            "title_first_line": f"Sample work {idx}",
            "metrics": {
                "plays": {"value": plays},
                "shares": {"value": shares},
                "comments": {"value": comments},
                "likes": {"value": likes},
                "favorites": {"value": likes // 2},
                "followers_gained": {"value": idx * 5},
                "bounce_2s_rate_percent": bounce,
                "completion_rate_percent": 15.0 + idx,
            },
        })
    path.write_text(json.dumps({"observed_at": "2026-12-30", "rows": rows}), encoding="utf-8")


class PingfenTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_custom_rubric_and_immutable_score(self):
        rubric = self.dir / "rubric.json"
        rubric.write_text(json.dumps({
            "version": "custom-1.0",
            "dimensions": {
                "H1": {"weight": 0.6, "name": "核心钩子"},
                "H2": {"weight": 0.4, "name": "可执行交付"},
            },
        }), encoding="utf-8")
        dims = self.dir / "dims.json"
        dims.write_text(json.dumps({"H1": 5, "H2": 2.5}), encoding="utf-8")
        rat = self.dir / "rat.json"
        rat.write_text(json.dumps({"H1": "前3秒直击痛点", "H2": "给了一半步骤"}), encoding="utf-8")
        out = self.dir / "pred.json"

        res = run_cli("score", "--episode", "EP01", "--dims", str(dims), "--rationale", str(rat), "--rubric", str(rubric), "--out", str(out))
        self.assertEqual(res.returncode, 0, res.stderr)
        data = json.loads(out.read_text("utf-8"))
        self.assertEqual(data["rubric_version"], "custom-1.0")
        self.assertEqual(data["total"], 80.0)
        self.assertEqual(data["grade"], "S")
        self.assertNotEqual(data["created_at"], "UNSET")

        # 不可变拒绝覆盖
        res2 = run_cli("score", "--episode", "EP01", "--dims", str(dims), "--rationale", str(rat), "--rubric", str(rubric), "--out", str(out))
        self.assertNotEqual(res2.returncode, 0)
        self.assertIn("immutable", res2.stderr)

        # report 使用自定义维度名
        rep = run_cli("report", "--prediction", str(out), "--rubric", str(rubric))
        self.assertEqual(rep.returncode, 0, rep.stderr)
        self.assertIn("核心钩子（H1）", rep.stdout)

    def test_actual_omitted_optional_metrics_not_filled_zero(self):
        snap = self.dir / "snap.json"
        base = self.dir / "base.json"
        make_snapshot(snap)
        self.assertEqual(run_cli("baseline", "--snapshot", str(snap), "--out", str(base)).returncode, 0)

        # 仅提供 plays=1500（低播放），故意省略 bounce_2s 等次级指标
        act_in = self.dir / "act.json"
        act_in.write_text(json.dumps({"episode": "EP_LOW", "window": "48h", "plays": 1500}), encoding="utf-8")
        res = run_cli("actual", "--data", str(act_in), "--baseline", str(base), "--stdout-only")
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        # 绝不能因省略 bounce_2s 被按 0% 跳出虚高算成高分
        self.assertIsNone(out["percentiles"]["bounce_inv"])
        self.assertEqual(out["layer_diagnosis"]["入口(2s跳出)"], "缺失")
        self.assertIn("bounce_2s", out["missing_metrics"])
        self.assertEqual(out["actual_score"], round(out["percentiles"]["plays"] * 100, 1))
        self.assertEqual(out["grade"], "D")

    def test_calibrate_recomputes_tampered_total_and_appends_log(self):
        pdir = self.dir / "preds"
        adir = self.dir / "acts"
        pdir.mkdir()
        adir.mkdir()

        full_dims_high = {k: 4.5 for k in ["T1", "T2", "T3", "T4", "F1", "F2", "F3", "R1", "R2", "Q1"]}
        full_dims_low = {k: 1.5 for k in ["T1", "T2", "T3", "T4", "F1", "F2", "F3", "R1", "R2", "Q1"]}

        # EP01 故意篡改存储的 total/grade，测试 calibrate 是否复算并检出高估线索
        (pdir / "EP01.json").write_text(json.dumps({
            "episode": "EP01", "mode": "PREDICT", "dimension_scores": full_dims_high,
            "total": 10.0, "grade": "D",
        }), encoding="utf-8")
        (adir / "EP01.json").write_text(json.dumps({
            "episode": "EP01", "mode": "ACTUAL", "plays": 1200, "grade": "D",
            "layer_diagnosis": {"入口(2s跳出)": "弱", "裂变(千播转)": "弱", "互动(千播评)": "中"},
        }), encoding="utf-8")

        (pdir / "EP02.json").write_text(json.dumps({
            "episode": "EP02", "mode": "PREDICT", "dimension_scores": full_dims_low,
            "total": 30.0, "grade": "D",
        }), encoding="utf-8")
        (adir / "EP02.json").write_text(json.dumps({
            "episode": "EP02", "mode": "ACTUAL", "plays": 2500, "grade": "D",
        }), encoding="utf-8")

        log_file = self.dir / "cal.jsonl"
        res = run_cli("calibrate", "--predictions", str(pdir), "--actuals", str(adir), "--log", str(log_file))
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertNotEqual(out["generated_at"], "UNSET")
        ep1 = next(p for p in out["pairs"] if p["episode"] == "EP01")
        self.assertEqual(ep1["total_source"], "RECOMPUTED")
        self.assertEqual(ep1["pred_total"], 90.0)
        self.assertEqual(ep1["pred_grade"], "S")
        self.assertEqual(ep1["gap"], 4)
        self.assertTrue(ep1["attribution_required"])
        self.assertTrue(any(d["dim"] == "T1" for d in ep1["suspect_dims"]))
        self.assertTrue(log_file.is_file())
        self.assertEqual(len(log_file.read_text("utf-8").strip().splitlines()), 1)

    def test_backtest_exploratory_rejects_duplicate_and_no_row_echo(self):
        bt = self.dir / "bt.json"
        bt.write_text(json.dumps([
            {"episode": "EP01", "total": 80, "log_plays": 10.0},
            {"episode": "EP01", "total": 70, "log_plays": 9.0},
            {"episode": "EP03", "total": 50, "log_plays": 8.0},
            {"episode": "EP04", "total": 30, "log_plays": 7.0},
        ]), encoding="utf-8")
        res = run_cli("backtest", "--data", str(bt), "--expect-top", "EP01", "--expect-bottom", "EP04", "--exploratory")
        self.assertNotEqual(res.returncode, 0)
        self.assertIn("DUPLICATE_EPISODE", res.stderr)

        bt2 = self.dir / "bt2.json"
        bt2.write_text(json.dumps([
            {"episode": "EP01", "log_plays": 10.0, "secret": "DO_NOT_ECHO"},
        ]), encoding="utf-8")
        res2 = run_cli("backtest", "--data", str(bt2), "--expect-top", "EP01", "--expect-bottom", "EP01", "--exploratory")
        self.assertNotEqual(res2.returncode, 0)
        self.assertNotIn("DO_NOT_ECHO", res2.stderr)


if __name__ == "__main__":
    unittest.main()
