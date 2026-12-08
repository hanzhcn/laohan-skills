#!/usr/bin/env python3
"""laohan-pingfen 机械计算器：baseline 分位 / 预测分合成 / 实际分 / 校准 / 回测。

语义打分（rubric 维度分）由执行模型按 references/scoring-rubric.md 给出；
本脚本只做确定性合成、分位、等级、校准对比与回测，保证可复算。
纯 stdlib；缺输入/非法值/越界权重一律非 0 退出。
"""
import argparse
import json
import math
import sys
from datetime import datetime
from pathlib import Path

GRADE_ORDER = ["D", "C", "B", "A", "S"]  # 低→高

DIMENSIONS = {  # v1.0 权重（与 references/scoring-rubric.md 同源；总权重=1）
    "T1": 0.12, "T2": 0.10, "T3": 0.10, "T4": 0.08,
    "F1": 0.13, "F2": 0.12, "F3": 0.10,
    "R1": 0.08, "R2": 0.07, "Q1": 0.10,
}

ACTUAL_WEIGHTS = {"plays": 0.45, "share_k": 0.25, "comment_k": 0.15, "bounce_inv": 0.10, "retain_k": 0.05}

SCORE_GRADE = [(80, "S"), (65, "A"), (50, "B"), (35, "C"), (0, "D")]


def die(msg, code=2):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(code)


def load_json(path):
    p = Path(path)
    if not p.is_file():
        die(f"file not found: {path}")
    try:
        return json.loads(p.read_text("utf-8"))
    except json.JSONDecodeError as e:
        die(f"invalid json {path}: {e}")


MAX_PLAYS = 2 ** 53 - 1  # JSON 安全整数上限；超出即不是有效播放计数


def valid_number(value, name, lo=None, hi=None, integer=False):
    """业务数值门：bool/非数/非有限/越界一律 ERROR 非 0 退出；合法值原样返回。"""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        die(f"{name} must be a number, got {type(value).__name__}: {value!r}")
    if isinstance(value, float) and not math.isfinite(value):
        die(f"{name} must be finite, got {value!r}")
    if integer and isinstance(value, float) and not value.is_integer():
        die(f"{name} must be an integer count, got {value!r}")
    if lo is not None and value < lo:
        die(f"{name} out of range: {value!r} (must be >= {lo})")
    if hi is not None and value > hi:
        die(f"{name} out of range: {value!r} (must be <= {hi})")
    return value


def now_iso():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def dim_score_error(k, v):
    """单维分值是否有效：有限数字且在 0-5。合格返回 None，否则返回原因；bool、字符串、null、NaN/Infinity、越界都不合格。"""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return f"dim {k} score must be a number, got {type(v).__name__}: {v!r}"
    if isinstance(v, float) and not math.isfinite(v):
        return f"dim {k} score must be finite, got {v!r}"
    if not (0 <= v <= 5):
        return f"dim {k} score {v} out of [0,5]"
    return None


def dimension_score_error(dims):
    """十维有效值校验（score / calibrate / backtest 共用）：十个维度都在，每维分值有效。
    合格返回 None，否则返回第一条原因。缺维或键在值坏的历史记录都不合格，但仍可由 report 读取。"""
    if not isinstance(dims, dict):
        return f"dimension_scores must be a JSON object {{dimension: score}}, got {type(dims).__name__}"
    unknown = sorted(set(dims) - set(DIMENSIONS))
    if unknown:
        return f"unknown dimensions: {unknown}; valid={sorted(DIMENSIONS)}"
    missing = sorted(set(DIMENSIONS) - set(dims))
    if missing:
        return f"missing dimensions: {missing}"
    for k in DIMENSIONS:
        bad = dim_score_error(k, dims[k])
        if bad:
            return bad
    return None


def compose_total(dims):
    """当前 score 的合成合同：各维 分值/5 × 权重 求和后 ×100，保留一位小数。调用前维度须已过 dimension_score_error。"""
    total_w = sum(DIMENSIONS.values())
    if abs(total_w - 1.0) > 1e-6:
        die(f"rubric weights sum {total_w} != 1.0")
    return round(sum(dims[k] / 5 * w for k, w in DIMENSIONS.items()) * 100, 1)


def score_to_grade(total):
    for th, g in SCORE_GRADE:
        if total >= th:
            return g
    return "D"


def grade_gap(pred, actual):
    """预测档-实际档差：正=高估。档位非法即退出。"""
    for g in (pred, actual):
        if g not in GRADE_ORDER:
            die(f"invalid grade: {g}")
    return GRADE_ORDER.index(pred) - GRADE_ORDER.index(actual)


# ---------- baseline ----------

def extract_rows(snapshot):
    rows = snapshot.get("rows")
    if not rows:
        die("snapshot has no rows")
    out = []
    for r in rows:
        m = r.get("metrics") or {}
        plays = (m.get("plays") or {}).get("value")
        if plays is None:
            die(f"row missing plays: {str(r.get('title_first_line'))[:40]}")
        plays = valid_number(plays, "row plays", lo=1, hi=MAX_PLAYS, integer=True)
        def val(k):
            v = (m.get(k) or {}).get("value")
            return v if isinstance(v, (int, float)) else 0
        k_plays = plays / 1000.0
        out.append({
            "published_at": r.get("published_at_cst"),
            "title": (r.get("title_first_line") or "")[:30],
            "plays": plays,
            "plays_approximate": bool((m.get("plays") or {}).get("approximate")),
            "likes": val("likes"), "comments": val("comments"), "shares": val("shares"),
            "favorites": val("favorites"), "followers_gained": val("followers_gained"),
            "completion_rate": m.get("completion_rate_percent") or 0,
            "bounce_2s": m.get("bounce_2s_rate_percent") or 0,
            "share_k": round(val("shares") / k_plays, 2) if plays else 0,
            "comment_k": round(val("comments") / k_plays, 3) if plays else 0,
            "like_fav_follower_k": round((val("likes") + val("favorites") + val("followers_gained")) / k_plays, 1) if plays else 0,
        })
    return out


def pct_rank(sorted_vals, x):
    """秩分位 0-1（=严格小于 x 的比例 + 相等半权）。"""
    n = len(sorted_vals)
    below = sum(1 for v in sorted_vals if v < x)
    equal = sum(1 for v in sorted_vals if v == x)
    return round((below + 0.5 * equal) / n, 3)


def cmd_baseline(args):
    rows = extract_rows(load_json(args.snapshot))
    if len(rows) < 8:
        print(f"WARN: N={len(rows)} < 8，分位降级为秩参考", file=sys.stderr)
    plays = sorted(r["plays"] for r in rows)
    med = plays[len(plays) // 2] if len(plays) % 2 else (plays[len(plays)//2 - 1] + plays[len(plays)//2]) / 2
    base = {
        "generated_from": str(args.snapshot),
        "observed_at": load_json(args.snapshot).get("observed_at"),
        "n_works": len(rows),
        "median_plays": med,
        "plays_quantiles": {f"P{p}": sorted(r["plays"] for r in rows)[max(0, int(len(rows)*p/100)-1 if p<100 else len(rows)-1)] for p in (25, 50, 75, 90)},
        "works": sorted(rows, key=lambda r: r["plays"], reverse=True),
        "note": "分位含全部在架作品（窗口口径混合：48h/7d/CONTEXT，见各期 actuals 的窗口标注）",
    }
    Path(args.out).write_text(json.dumps(base, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"baseline: N={len(rows)} median={med:.0f} P90={base['plays_quantiles']['P90']} -> {args.out}")


# ---------- predict ----------

def cmd_score(args):
    dims = load_json(args.dims)
    if not isinstance(dims, dict):
        die(f"dims must be a JSON object {{dimension: score}}: {args.dims}")
    unknown = set(dims) - set(DIMENSIONS)
    if unknown:
        die(f"unknown dimensions: {sorted(unknown)}; valid={sorted(DIMENSIONS)}")
    missing = set(DIMENSIONS) - set(dims)
    if not dims:
        die("no dimensions scored: an informal preview needs at least one dimension; nothing is written")
    if missing and not args.allow_missing:
        die(f"missing dimensions: {sorted(missing)} (use --allow-missing for an informal preview; nothing is written)")
    total_w = sum(DIMENSIONS.values())
    if abs(total_w - 1.0) > 1e-6:
        die(f"rubric weights sum {total_w} != 1.0")
    rationale = {}
    if args.rationale:
        rationale = load_json(args.rationale)
        if not isinstance(rationale, dict):
            die(f"rationale must be a JSON object {{dimension: reason}}: {args.rationale}")
        unknown = set(rationale) - set(DIMENSIONS)
        if unknown:
            die(f"unknown rationale dimensions: {sorted(unknown)}; valid={sorted(DIMENSIONS)}")
        for k, v in rationale.items():
            if not isinstance(v, str) or not v.strip():
                die(f"rationale {k} must be a non-empty string")
        lacking = [k for k in dims if k not in rationale]
        if lacking and not args.allow_missing:
            die(f"missing rationale for dimensions: {lacking} (use --allow-missing to score without them)")
    for k, v in dims.items():
        bad = dim_score_error(k, v)
        if bad:
            die(bad)
    if missing:
        # 部分评分只给非正式预览：缺维不按 0 合成，不出总分与档位，不写 predictions，同 episode 补全十维后可出正式预测。
        print(json.dumps({
            "episode": args.episode,
            "rubric_version": args.rubric_version,
            "created_at": args.created_at or now_iso(),
            "mode": "PREDICT_PREVIEW",
            "formal": False,
            "dimension_scores": dims,
            "dimension_rationale": rationale,
            "weights": {k: w for k, w in DIMENSIONS.items() if k in dims},
            "missing_dimensions": sorted(missing),
            "total": None, "grade": None, "immutable": False,
            "notes": args.notes or "",
            "notice": f"非正式预览：缺 {len(missing)} 个维度（{'、'.join(sorted(missing))}），未出总分与档位，未写 predictions；补全十维后重跑 score",
        }, ensure_ascii=False, indent=1))
        return
    total = compose_total(dims)
    report = {
        "episode": args.episode,
        "rubric_version": args.rubric_version,
        "created_at": args.created_at or now_iso(),
        "mode": "PREDICT",
        "dimension_scores": dims,
        "dimension_rationale": rationale,
        "weights": {k: w for k, w in DIMENSIONS.items() if k in dims},
        "total": total,
        "grade": score_to_grade(total),
        "immutable": True,
        "notes": args.notes or "",
    }
    out = Path(args.out) if args.out else Path(f"predictions/{args.episode}.json")
    if out.exists() and not args.stdout_only:
        die(f"prediction exists, refuse to overwrite (immutable): {out}")
    if args.stdout_only:
        print(json.dumps(report, ensure_ascii=False, indent=1))
    else:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", "utf-8")
        print(f"prediction {args.episode}: total={total} grade={report['grade']} -> {out}")


# ---------- actual ----------

def cmd_actual(args):
    data = load_json(args.data)
    base = load_json(args.baseline)
    if not isinstance(data, dict) or not isinstance(base, dict):
        die("actual data and baseline must be JSON objects")
    required = ["episode", "window", "plays"]
    for k in required:
        if k not in data:
            die(f"actual data missing field: {k}")
    if data["window"] in ("13h", "first_read"):
        die("13h 内读数无判定效力（EP08 判例），拒绝出正式等级")
    # 先过数值门再计算：任何无效读数都在落盘前业务拒绝，不留下正式 actual
    raw = data["plays"]
    if raw is None or (type(raw) in (int, float) and raw == 0):
        die("plays is 0/None: platform no data or zero plays, no formal grade (record PENDING(window))")
    plays = valid_number(raw, "plays", lo=1, hi=MAX_PLAYS, integer=True)
    for k in ("share_k", "comment_k", "bounce_2s", "like_fav_follower_k"):
        if k in data and data[k] is None:
            die(f"metric {k} is null: platform no data, no formal grade (record PENDING(window))")
    for k in ("share_k", "comment_k", "like_fav_follower_k"):
        if data.get(k) is not None:
            valid_number(data[k], k, lo=0)
    for k in ("bounce_2s", "completion_rate"):
        if data.get(k) is not None:
            valid_number(data[k], f"{k} (percent 0-100)", lo=0, hi=100)
    works = base.get("works") or die("baseline has no works")
    plays_vals = sorted(w["plays"] for w in works)
    share_vals = sorted(w.get("share_k", 0) for w in works)
    comm_vals = sorted(w.get("comment_k", 0) for w in works)
    bounce_vals = sorted(w.get("bounce_2s", 0) for w in works)
    retain_vals = sorted(w.get("like_fav_follower_k", 0) for w in works)
    med = base["median_plays"]

    p_plays = pct_rank(plays_vals, plays)
    p_share = pct_rank(share_vals, data.get("share_k", 0))
    p_comm = pct_rank(comm_vals, data.get("comment_k", 0))
    p_bounce_inv = 1 - pct_rank(bounce_vals, data.get("bounce_2s", 0))  # 跳出越低越好
    p_retain = pct_rank(retain_vals, data.get("like_fav_follower_k", 0))
    total = round(100 * sum(ACTUAL_WEIGHTS[k] * v for k, v in
                  {"plays": p_plays, "share_k": p_share, "comment_k": p_comm,
                   "bounce_inv": p_bounce_inv, "retain_k": p_retain}.items()), 1)

    # 等级：播放主导 + 结构证据
    mult = plays / med if med else 0
    if mult >= 3 or p_plays >= 0.9:
        grade = "S"
    elif p_plays >= 0.75:
        grade = "A"
    elif p_plays >= 0.5:
        grade = "B"
    elif p_plays >= 0.25:
        grade = "C"
    else:
        grade = "D"

    layers = {
        "入口(2s跳出)": ("强" if p_bounce_inv >= 0.7 else "弱" if p_bounce_inv <= 0.3 else "中"),
        "裂变(千播转)": ("强" if p_share >= 0.7 else "弱" if p_share <= 0.3 else "中"),
        "互动(千播评)": ("强" if p_comm >= 0.7 else "弱" if p_comm <= 0.3 else "中"),
    }
    flags = []
    if grade in ("S", "A") and data.get("completion_rate") is not None:
        comp_rank = pct_rank(sorted(w.get("completion_rate", 0) for w in works), data["completion_rate"])
        if comp_rank <= 0.3:
            flags.append("结构性险胜候选：播放高但完播分位垫底（EP06 转发飞轮模式）")
    if p_bounce_inv >= 0.7 and p_plays <= 0.4:
        flags.append("入口强无裂变：跳出优但播放低（EP03R 模式，第二门断）")

    report = {
        "episode": data["episode"], "mode": "ACTUAL", "window": data["window"],
        "source": data.get("source", "UNSET"),
        "plays": plays, "vs_median": round(mult, 2),
        "metrics": {k: data.get(k) for k in ("share_k", "comment_k", "bounce_2s", "completion_rate", "like_fav_follower_k")},
        "percentiles": {"plays": p_plays, "share_k": p_share, "comment_k": p_comm,
                        "bounce_inv": round(p_bounce_inv, 3), "retain": p_retain},
        "actual_score": total, "grade": grade,
        "layer_diagnosis": layers, "flags": flags,
        "baseline_n": base.get("n_works"), "immutable": False,
    }
    out = Path(args.out) if args.out else Path(f"actuals/{data['episode']}.json")
    if args.stdout_only:
        print(json.dumps(report, ensure_ascii=False, indent=1))
    else:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", "utf-8")
        print(f"actual {data['episode']}: score={total} grade={grade} ({data['window']}) -> {out}")


# ---------- report ----------

DIM_NAMES = {
    "T1": "标题分派冲突力", "T2": "场景日常高频", "T3": "数字具体性", "T4": "外行3秒可读",
    "F1": "转发对象明确", "F2": "可抄制度密度", "F3": "前5秒兑现标题",
    "R1": "结尾双件套", "R2": "问题报数式", "Q1": "质量门达成",
}


def cmd_report(args):
    pred = load_json(args.prediction)
    if pred.get("mode") != "PREDICT":
        die(f"not a PREDICT file: {args.prediction}")
    dim_scores = pred.get("dimension_scores") or {}
    rationale = pred.get("dimension_rationale") or {}
    missing_dims = [k for k in DIMENSIONS if k not in dim_scores]
    lines = [f"# {pred['episode']} 爆款预评分（laohan-pingfen {pred.get('rubric_version','?')}）", "",
             f"**总分 {pred['total']}/100 · 档位 {pred['grade']}** · 评分时间 {pred.get('created_at','?')}（预测不可改）", ""]
    if missing_dims:
        lines += [f"**⚠ 部分评分（非正式）**：缺 {len(missing_dims)} 个维度（{'、'.join(missing_dims)}），上面的总分与档位是缺维计 0 合成的旧记录，不作为正式等级，不纳入校准；同 episode 可补全十维后另出正式预测。", ""]
    if pred.get("predicted_plays_anchor"):
        lines += [f"- 播放预期锚：{pred['predicted_plays_anchor']}", ""]
    cell = lambda k: str(rationale.get(k) or "").replace("|", "\\|").replace("\n", " ").strip() or "—（未记录理由）"
    lines += ["| 维度 | 得分 | 一句话依据 |", "|---|---|---|"]
    for k in ["T1", "T2", "T3", "T4", "F1", "F2", "F3", "R1", "R2", "Q1"]:
        if k in dim_scores:
            lines.append(f"| {DIM_NAMES[k]}（{k}） | {dim_scores[k]}/5 | {cell(k)} |")
    lacking = [k for k in dim_scores if not rationale.get(k)]
    if lacking:
        lines += ["", f"**⚠ 依据缺失**：{len(lacking)} 个维度未记录一句话理由（{'、'.join(lacking)}）——旧预测或 score 未传 --rationale；归因时不得当作已留理由。"]
    if pred.get("env_risk"):
        lines += ["", f"**⚠ 环境风险**：{pred['env_risk']}"]
    if pred.get("notes"):
        lines += ["", f"备注：{pred['notes']}"]
    lines += ["", "---", "发布后 48h 出实际分、7d 终判并自动校准评分机制（档差≥2 强制归因）。"]
    text = "\n".join(lines) + "\n"
    if args.out:
        Path(args.out).write_text(text, "utf-8")
        print(f"report -> {args.out}")
    else:
        print(text)


# ---------- calibrate / backtest ----------

def spearman(xs, ys):
    def ranks(v):
        order = sorted(range(len(v)), key=lambda i: v[i])
        r = [0.0] * len(v)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and v[order[j+1]] == v[order[i]]:
                j += 1
            avg = (i + j) / 2 + 1
            for k in range(i, j + 1):
                r[order[k]] = avg
            i = j + 1
        return r
    rx, ry = ranks(xs), ranks(ys)
    n = len(xs)
    mx, my = sum(rx)/n, sum(ry)/n
    num = sum((a-mx)*(b-my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a-mx)**2 for a in rx) * sum((b-my)**2 for b in ry))
    return round(num/den, 3) if den else 0.0


def cmd_calibrate(args):
    pdir, adir = Path(args.predictions), Path(args.actuals)
    pairs = []
    skipped_partial = []
    skipped_invalid = []
    for pf in sorted(pdir.glob("*.json")):
        af = adir / pf.name
        if not af.is_file():
            continue
        pred, act = load_json(pf), load_json(af)
        dims = pred.get("dimension_scores") if isinstance(pred, dict) else None
        dims = dims if isinstance(dims, dict) else {}
        # 只有十维齐全且每维分值有效的预测才与实际分可比；历史部分评分、键在值坏的记录都不进校准与归因。
        if set(DIMENSIONS) - set(dims):
            skipped_partial.append(pf.stem)
            continue
        bad = dimension_score_error(dims)
        if bad:
            skipped_invalid.append({"episode": pf.stem, "reason": bad})
            continue
        gap = grade_gap(pred["grade"], act["grade"])
        verdict = "CALIBRATED" if gap == 0 else ("OVERESTIMATED" if gap > 0 else "UNDERESTIMATED")
        pairs.append({"episode": pf.stem, "pred_total": pred["total"], "pred_grade": pred["grade"],
                      "actual_grade": act["grade"], "gap": gap, "verdict": verdict,
                      "attribution_required": abs(gap) >= 2})
    if not pairs:
        die(f"no complete-dimension prediction+actual pairs found (skipped partial: {skipped_partial}; skipped invalid: {skipped_invalid})")
    n_cal = sum(1 for p in pairs if p["verdict"] == "CALIBRATED")
    rho = spearman([p["pred_total"] for p in pairs],
                   [math.log(load_json(Path(args.actuals)/f"{p['episode']}.json")["plays"]) for p in pairs])
    out = {"generated_at": args.created_at or "UNSET", "pairs": pairs, "skipped_partial": skipped_partial,
           "skipped_invalid": skipped_invalid,
           "calibrated_rate": round(n_cal/len(pairs), 3), "spearman_pred_vs_logplays": rho,
           "attribution_backlog": [p["episode"] for p in pairs if p["attribution_required"]]}
    print(json.dumps(out, ensure_ascii=False, indent=1))


def cmd_backtest(args):
    """正式回测输入 [{episode, log_plays, prediction}]，输出区分度。top 判定按档位+容差（并列同档不算退位）。
    正式结果只用可追溯的十维有效预测：每行指向一份预测文件，先逐行校验，全部合格后才计行数与首尾极值。
    每期只计一次：行的 episode 必须与预测文件记录的 episode 一致，同一期或同一文件出现两次即 ERROR。
    正式判据不取文件里外部给的总分：先按当前 score 合成合同（compose_total）用十维分值验算，文件总分/档位与之一致才沿用，
    不一致（手改过、旧 rubric 权重）就用十维分值的当前合成值，并在结果 totals 里逐行记录。
    --exploratory 读旧的三字段汇总 [{episode, total, log_plays}]，只出相关性与首尾，不出正式 pass。"""
    rows_in = load_json(args.data)
    if not isinstance(rows_in, list):
        die(f"backtest data must be a JSON list, got {type(rows_in).__name__}")
    data_dir = Path(args.data).parent
    rows = []
    totals = []
    seen_episodes, seen_files = set(), {}
    for idx, r in enumerate(rows_in):
        # 具名 ERROR 只报位置与类型，不回显输入对象。
        if not isinstance(r, dict) or not isinstance(r.get("episode"), str) or not r["episode"].strip():
            die(f"ROW_EPISODE_INVALID: backtest row {idx + 1} must be a JSON object with a non-empty string episode")
        ep = r["episode"]
        if not args.exploratory:
            if ep in seen_episodes:
                die(f"DUPLICATE_EPISODE: backtest row {ep} appears more than once; each episode counts once")
            seen_episodes.add(ep)
        if "log_plays" not in r:
            die(f"ROW_FIELD_MISSING: backtest row {ep} missing log_plays")
        log_plays = valid_number(r["log_plays"], f"backtest {ep} log_plays")
        if args.exploratory:
            if "total" not in r:
                die(f"backtest row missing total: {r}")
            total = valid_number(r["total"], f"backtest {ep} total", lo=0, hi=100)
        else:
            if "prediction" not in r:
                die(f"backtest row {ep} has no prediction: a formal backtest only uses traceable ten-dimension predictions; "
                    f"point each row at its predictions/<EP>.json, or pass --exploratory for three-field summaries (no formal pass)")
            raw_path = r["prediction"]
            if not isinstance(raw_path, str) or not raw_path.strip():
                die(f"PREDICTION_PATH_INVALID: backtest row {ep} prediction must be a non-empty path string")
            # 相对路径只按数据文件所在目录解释，不退回当前工作目录：别处的同名文件不会被误用。
            pf = Path(raw_path)
            if not pf.is_absolute():
                pf = data_dir / pf
            if not pf.is_file():
                die(f"PREDICTION_FILE_NOT_FOUND: backtest row {ep}: prediction file not found: {pf} (relative paths resolve against the data file's directory)")
            file_key = str(pf.resolve())
            if file_key in seen_files:
                die(f"DUPLICATE_PREDICTION_FILE: backtest row {ep} reuses the prediction file already used by row {seen_files[file_key]}")
            pred = load_json(pf)
            bad = None if isinstance(pred, dict) else f"prediction must be a JSON object, got {type(pred).__name__}"
            if bad is None and pred.get("mode", "PREDICT") != "PREDICT":
                bad = f"prediction mode is of type {type(pred.get('mode')).__name__}, not a PREDICT record"
            if bad is None:
                bad = dimension_score_error(pred.get("dimension_scores"))
            if bad:
                die(f"backtest row {ep}: prediction {pf} is not a valid ten-dimension prediction ({bad}); "
                    f"re-score it with `score` before backtesting")
            if pred.get("episode") != ep:
                die(f"PREDICTION_EPISODE_MISMATCH: backtest row {ep} points at a prediction file that records a different episode")
            seen_files[file_key] = ep
            # 正式判据 = 十维分值按当前合成合同的值；文件里的总分/档位只在与之一致时沿用，不一致也不采信。
            total = compose_total(pred["dimension_scores"])
            stored = pred.get("total")
            stored = stored if isinstance(stored, (int, float)) and not isinstance(stored, bool) and math.isfinite(stored) else None
            consistent = stored is not None and abs(stored - total) <= 0.05 and pred.get("grade") == score_to_grade(total)
            totals.append({"episode": ep, "total": total, "stored_total": stored,
                           "total_source": "STORED" if consistent else "RECOMPUTED"})
        rows.append({"episode": ep, "total": total, "log_plays": log_plays})
    # 行数与预期极值都在逐行校验之后才计算：任何一行不可追溯即整体非 0 退出，不出结果。
    if len(rows) < 4:
        die("backtest needs >=4 rows")
    episodes = [r["episode"] for r in rows]
    if args.expect_top not in episodes or args.expect_bottom not in episodes:
        die("expect-top/expect-bottom episode not in backtest rows")
    rho = spearman([r["total"] for r in rows], [r["log_plays"] for r in rows])
    best = max(rows, key=lambda r: r["total"])
    worst = min(rows, key=lambda r: r["total"])
    expect_top_total = next((r["total"] for r in rows if r["episode"] == args.expect_top), None)
    expect_bot_total = next((r["total"] for r in rows if r["episode"] == args.expect_bottom), None)
    top_ok = (best["episode"] == args.expect_top
              or (best["total"] - expect_top_total) <= args.tolerance
              and score_to_grade(best["total"]) == score_to_grade(expect_top_total))
    bottom_ok = (worst["episode"] == args.expect_bottom
                 or (expect_bot_total - worst["total"]) <= args.tolerance
                 and score_to_grade(worst["total"]) == score_to_grade(expect_bot_total))
    out = {"spearman": rho, "top": best["episode"], "bottom": worst["episode"], "tolerance": args.tolerance}
    if args.exploratory:
        out.update({"mode": "EXPLORATORY", "formal": False, "pass": None,
                    "notice": "探索性：三字段汇总没有十维分值证据，只供与历史统计比较，不构成正式回测通过"})
    else:
        out.update({"mode": "BACKTEST", "formal": True, "pass": rho > 0 and top_ok and bottom_ok})
        if any(t["total_source"] == "RECOMPUTED" for t in totals):
            out["totals"] = totals
            out["notice"] = "有预测文件的总分/档位与十维分值按当前 score 合成合同的值不一致，正式计算用的是当前合成值（RECOMPUTED 行），不采信文件里的总分"
    print(json.dumps(out, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser(description="laohan-pingfen deterministic scorer")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("baseline"); b.add_argument("--snapshot", required=True); b.add_argument("--out", required=True); b.set_defaults(fn=cmd_baseline)
    s = sub.add_parser("score"); s.add_argument("--episode", required=True); s.add_argument("--dims", required=True)
    s.add_argument("--rubric-version", default="v1.0"); s.add_argument("--created-at"); s.add_argument("--notes"); s.add_argument("--rationale")
    s.add_argument("--out"); s.add_argument("--allow-missing", action="store_true"); s.add_argument("--stdout-only", action="store_true"); s.set_defaults(fn=cmd_score)
    a = sub.add_parser("actual"); a.add_argument("--data", required=True); a.add_argument("--baseline", required=True)
    a.add_argument("--out"); a.add_argument("--stdout-only", action="store_true"); a.set_defaults(fn=cmd_actual)
    rp = sub.add_parser("report"); rp.add_argument("--prediction", required=True); rp.add_argument("--out"); rp.set_defaults(fn=cmd_report)
    c = sub.add_parser("calibrate"); c.add_argument("--predictions", default="predictions"); c.add_argument("--actuals", default="actuals"); c.add_argument("--created-at"); c.set_defaults(fn=cmd_calibrate)
    t = sub.add_parser("backtest"); t.add_argument("--data", required=True); t.add_argument("--expect-top", required=True); t.add_argument("--expect-bottom", required=True); t.add_argument("--tolerance", type=float, default=2.0)
    t.add_argument("--exploratory", action="store_true", help="只读旧三字段汇总 [{episode,total,log_plays}]，出相关性与首尾，不出正式 pass"); t.set_defaults(fn=cmd_backtest)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
