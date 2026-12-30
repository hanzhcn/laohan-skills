#!/usr/bin/env python3
"""laohan-pingfen 确定性评分与校准引擎（纯 Python stdlib）。

功能：
  - baseline  : 根据账号历史作品快照计算中位数与分位基线
  - score     : 合成发布前不可变预测分（支持 --rubric 外置自定义维度与权重）
  - report    : 将预测 JSON 渲染为可读 Markdown 评分卡
  - actual    : 按账号分位计算发布后实际分与三层诊断（缺失次级指标动态归一化，绝不静默填 0）
  - calibrate : 对比预测与实际档差、复算防篡改总分、计算 Spearman 相关并可选追加日志
  - backtest  : 基于绑定预测文件的历史回测区分度验证
"""
import argparse
import json
import math
import sys
from datetime import datetime
from pathlib import Path

GRADE_ORDER = ["D", "C", "B", "A", "S"]  # 低 -> 高

DEFAULT_RUBRIC_VERSION = "v2.0"
DEFAULT_DIMENSIONS = {
    "T1": 0.12, "T2": 0.10, "T3": 0.10, "T4": 0.08,
    "F1": 0.13, "F2": 0.12, "F3": 0.10,
    "R1": 0.08, "R2": 0.07, "Q1": 0.10,
}
DEFAULT_DIM_NAMES = {
    "T1": "标题分派冲突力", "T2": "场景高频共鸣", "T3": "具体数字/硬细节", "T4": "外行3秒可读",
    "F1": "转发对象明确", "F2": "可抄方法/清单密度", "F3": "前5秒兑现标题",
    "R1": "结尾承接设计", "R2": "评论问题低门槛", "Q1": "制作与合规达成",
}

ACTUAL_WEIGHTS = {
    "plays": 0.45,
    "share_k": 0.25,
    "comment_k": 0.15,
    "bounce_inv": 0.10,
    "retain_k": 0.05,
}

SCORE_GRADE = [(80, "S"), (65, "A"), (50, "B"), (35, "C"), (0, "D")]
MAX_PLAYS = 2 ** 53 - 1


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


def valid_number(value, name, lo=None, hi=None, integer=False):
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


def load_rubric(path=None, version_override=None):
    """加载外置 rubric JSON 或返回内置默认 10 维 rubric。"""
    if not path:
        return (
            version_override or DEFAULT_RUBRIC_VERSION,
            dict(DEFAULT_DIMENSIONS),
            dict(DEFAULT_DIM_NAMES),
        )
    raw = load_json(path)
    if not isinstance(raw, dict):
        die(f"rubric must be a JSON object: {path}")
    dims_raw = raw.get("dimensions") if "dimensions" in raw else raw
    if not isinstance(dims_raw, dict) or not dims_raw:
        die(f"rubric dimensions must be a non-empty object: {path}")
    weights = {}
    names = {}
    for k, v in dims_raw.items():
        if not isinstance(k, str) or not k.strip():
            die(f"invalid dimension key in rubric: {k!r}")
        if isinstance(v, dict):
            w = valid_number(v.get("weight"), f"rubric weight {k}", lo=0.0, hi=1.0)
            weights[k] = float(w)
            names[k] = str(v.get("name") or DEFAULT_DIM_NAMES.get(k, k))
        else:
            w = valid_number(v, f"rubric weight {k}", lo=0.0, hi=1.0)
            weights[k] = float(w)
            names[k] = DEFAULT_DIM_NAMES.get(k, k)
    total_w = sum(weights.values())
    if abs(total_w - 1.0) > 1e-6:
        die(f"rubric weights sum {total_w:.6f} != 1.0 ({path})")
    ver = version_override or str(raw.get("version") or DEFAULT_RUBRIC_VERSION)
    return ver, weights, names


def dim_score_error(k, v):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return f"dim {k} score must be a number, got {type(v).__name__}: {v!r}"
    if isinstance(v, float) and not math.isfinite(v):
        return f"dim {k} score must be finite, got {v!r}"
    if not (0 <= v <= 5):
        return f"dim {k} score {v} out of [0,5]"
    return None


def dimension_score_error(dims, weights):
    if not isinstance(dims, dict):
        return f"dimension_scores must be a JSON object {{dimension: score}}, got {type(dims).__name__}"
    unknown = sorted(set(dims) - set(weights))
    if unknown:
        return f"unknown dimensions: {unknown}; valid={sorted(weights)}"
    missing = sorted(set(weights) - set(dims))
    if missing:
        return f"missing dimensions: {missing}"
    for k in weights:
        bad = dim_score_error(k, dims[k])
        if bad:
            return bad
    return None


def compose_total(dims, weights):
    total_w = sum(weights.values())
    if abs(total_w - 1.0) > 1e-6:
        die(f"rubric weights sum {total_w} != 1.0")
    return round(sum(dims[k] / 5.0 * w for k, w in weights.items()) * 100.0, 1)


def score_to_grade(total):
    for th, g in SCORE_GRADE:
        if total >= th:
            return g
    return "D"


def grade_gap(pred, actual):
    for g in (pred, actual):
        if g not in GRADE_ORDER:
            die(f"invalid grade: {g}")
    return GRADE_ORDER.index(pred) - GRADE_ORDER.index(actual)


def pct_rank(sorted_vals, x):
    """秩分位 0-1（严格小于比例 + 相等半权）。"""
    n = len(sorted_vals)
    if n == 0:
        return 0.5
    below = sum(1 for v in sorted_vals if v < x)
    equal = sum(1 for v in sorted_vals if v == x)
    return round((below + 0.5 * equal) / n, 3)


def quantile_value(sorted_vals, p):
    """与 pct_rank 一致的线性插值分位数（p in [0, 100]）。"""
    n = len(sorted_vals)
    if n == 0:
        return 0
    if n == 1:
        return sorted_vals[0]
    pos = (p / 100.0) * (n - 1)
    lo = int(math.floor(pos))
    hi = int(math.ceil(pos))
    if lo == hi:
        return sorted_vals[lo]
    frac = pos - lo
    val = sorted_vals[lo] + frac * (sorted_vals[hi] - sorted_vals[lo])
    return round(val, 1)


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

        def opt_val(k):
            v = (m.get(k) or {}).get("value")
            return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None

        k_plays = plays / 1000.0
        likes = opt_val("likes")
        comments = opt_val("comments")
        shares = opt_val("shares")
        favorites = opt_val("favorites")
        followers = opt_val("followers_gained")
        retain_parts = [x for x in (likes, favorites, followers) if x is not None]
        out.append({
            "published_at": r.get("published_at_cst"),
            "title": (r.get("title_first_line") or "")[:30],
            "plays": plays,
            "plays_approximate": bool((m.get("plays") or {}).get("approximate")),
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "favorites": favorites,
            "followers_gained": followers,
            "completion_rate": m.get("completion_rate_percent"),
            "bounce_2s": m.get("bounce_2s_rate_percent"),
            "share_k": round(shares / k_plays, 2) if shares is not None else None,
            "comment_k": round(comments / k_plays, 3) if comments is not None else None,
            "like_fav_follower_k": round(sum(retain_parts) / k_plays, 1) if retain_parts else None,
        })
    return out


def cmd_baseline(args):
    snapshot = load_json(args.snapshot)
    rows = extract_rows(snapshot)
    if len(rows) < 8:
        print(f"WARN: N={len(rows)} < 8，分位降级为秩参考", file=sys.stderr)
    plays = sorted(r["plays"] for r in rows)
    med = quantile_value(plays, 50)
    base = {
        "generated_from": str(args.snapshot),
        "observed_at": snapshot.get("observed_at"),
        "n_works": len(rows),
        "median_plays": med,
        "plays_quantiles": {f"P{p}": quantile_value(plays, p) for p in (25, 50, 75, 90)},
        "works": sorted(rows, key=lambda r: r["plays"], reverse=True),
        "note": "分位含全部在架作品（窗口口径以各期 actuals 的 window 字段为准）",
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(base, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(f"baseline: N={len(rows)} median={med} P90={base['plays_quantiles']['P90']} -> {args.out}")


# ---------- predict ----------

def cmd_score(args):
    rubric_ver, weights, _ = load_rubric(args.rubric, args.rubric_version)
    dims = load_json(args.dims)
    if not isinstance(dims, dict):
        die(f"dims must be a JSON object {{dimension: score}}: {args.dims}")
    unknown = set(dims) - set(weights)
    if unknown:
        die(f"unknown dimensions: {sorted(unknown)}; valid={sorted(weights)}")
    missing = set(weights) - set(dims)
    if not dims:
        die("no dimensions scored: an informal preview needs at least one dimension; nothing is written")
    if missing and not args.allow_missing:
        die(f"missing dimensions: {sorted(missing)} (use --allow-missing for an informal preview; nothing is written)")

    rationale = {}
    if args.rationale:
        rationale = load_json(args.rationale)
        if not isinstance(rationale, dict):
            die(f"rationale must be a JSON object {{dimension: reason}}: {args.rationale}")
        unknown_r = set(rationale) - set(weights)
        if unknown_r:
            die(f"unknown rationale dimensions: {sorted(unknown_r)}; valid={sorted(weights)}")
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
        print(json.dumps({
            "episode": args.episode,
            "rubric_version": rubric_ver,
            "created_at": args.created_at or now_iso(),
            "mode": "PREDICT_PREVIEW",
            "formal": False,
            "dimension_scores": dims,
            "dimension_rationale": rationale,
            "weights": {k: w for k, w in weights.items() if k in dims},
            "missing_dimensions": sorted(missing),
            "total": None,
            "grade": None,
            "immutable": False,
            "notes": args.notes or "",
            "notice": f"非正式预览：缺 {len(missing)} 个维度（{'、'.join(sorted(missing))}），未出总分与档位，未写 predictions",
        }, ensure_ascii=False, indent=2))
        return

    total = compose_total(dims, weights)
    report = {
        "episode": args.episode,
        "rubric_version": rubric_ver,
        "created_at": args.created_at or now_iso(),
        "mode": "PREDICT",
        "dimension_scores": dims,
        "dimension_rationale": rationale,
        "weights": dict(weights),
        "total": total,
        "grade": score_to_grade(total),
        "immutable": True,
        "notes": args.notes or "",
    }
    out = Path(args.out) if args.out else Path(f"predictions/{args.episode}.json")
    if out.exists() and not args.stdout_only:
        die(f"prediction exists, refuse to overwrite (immutable): {out}")
    if args.stdout_only:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf-8")
        print(f"prediction {args.episode}: total={total} grade={report['grade']} -> {out}")


# ---------- actual ----------

def cmd_actual(args):
    data = load_json(args.data)
    base = load_json(args.baseline)
    if not isinstance(data, dict) or not isinstance(base, dict):
        die("actual data and baseline must be JSON objects")
    for k in ("episode", "window", "plays"):
        if k not in data:
            die(f"actual data missing field: {k}")
    if data["window"] in ("13h", "first_read"):
        die("早期冷启动窗口（如 13h 内）读数无正式判定效力，请记 PENDING(window)")

    raw_plays = data["plays"]
    if raw_plays is None or (type(raw_plays) in (int, float) and raw_plays == 0):
        die("plays is 0/None: platform no data or zero plays, no formal grade (record PENDING(window))")
    plays = valid_number(raw_plays, "plays", lo=1, hi=MAX_PLAYS, integer=True)

    for k in ("share_k", "comment_k", "bounce_2s", "like_fav_follower_k"):
        if k in data and data[k] is None:
            die(f"metric {k} is null: platform no data, omit unavailable optional metrics or record PENDING(window)")
    for k in ("share_k", "comment_k", "like_fav_follower_k"):
        if k in data:
            valid_number(data[k], k, lo=0)
    for k in ("bounce_2s", "completion_rate"):
        if k in data and data[k] is not None:
            valid_number(data[k], f"{k} (percent 0-100)", lo=0, hi=100)

    works = base.get("works")
    if not works:
        die("baseline has no works")

    plays_vals = sorted(w["plays"] for w in works if isinstance(w.get("plays"), (int, float)))
    share_vals = sorted(w["share_k"] for w in works if isinstance(w.get("share_k"), (int, float)))
    comm_vals = sorted(w["comment_k"] for w in works if isinstance(w.get("comment_k"), (int, float)))
    bounce_vals = sorted(w["bounce_2s"] for w in works if isinstance(w.get("bounce_2s"), (int, float)))
    retain_vals = sorted(w["like_fav_follower_k"] for w in works if isinstance(w.get("like_fav_follower_k"), (int, float)))
    med = base.get("median_plays") or quantile_value(plays_vals, 50)

    # 绝不对缺失次级指标静默填 0：仅用实际提供且基线可比的指标动态归一化权重
    p_plays = pct_rank(plays_vals, plays)
    available = {"plays": p_plays}
    missing_metrics = []

    def try_rank(field, weight_key, vals, invert=False):
        if field not in data or not vals:
            missing_metrics.append(field)
            return None
        r = pct_rank(vals, data[field])
        val = round(1.0 - r, 3) if invert else r
        available[weight_key] = val
        return val

    p_share = try_rank("share_k", "share_k", share_vals, invert=False)
    p_comm = try_rank("comment_k", "comment_k", comm_vals, invert=False)
    p_bounce_inv = try_rank("bounce_2s", "bounce_inv", bounce_vals, invert=True)
    p_retain = try_rank("like_fav_follower_k", "retain_k", retain_vals, invert=False)

    active_weight_sum = sum(ACTUAL_WEIGHTS[k] for k in available)
    total = round(
        100.0 * sum((ACTUAL_WEIGHTS[k] / active_weight_sum) * v for k, v in available.items()),
        1,
    )

    mult = plays / med if med else 0.0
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

    def layer_label(val):
        if val is None:
            return "缺失"
        return "强" if val >= 0.7 else ("弱" if val <= 0.3 else "中")

    layers = {
        "入口(2s跳出)": layer_label(p_bounce_inv),
        "裂变(千播转)": layer_label(p_share),
        "互动(千播评)": layer_label(p_comm),
    }

    flags = []
    if grade in ("S", "A") and data.get("completion_rate") is not None:
        comp_vals = sorted(w["completion_rate"] for w in works if isinstance(w.get("completion_rate"), (int, float)))
        if comp_vals and pct_rank(comp_vals, data["completion_rate"]) <= 0.3:
            flags.append("结构性险胜：播放处于高档但完播分位偏低（转发飞轮驱动）")
    if p_bounce_inv is not None and p_bounce_inv >= 0.7 and p_plays <= 0.4:
        flags.append("入口强无裂变：2s 跳出表现优但总播放偏低（第二道门裂变断裂）")
    if missing_metrics:
        flags.append(f"部分次级指标缺失，实际分已按可用指标重归一化: {', '.join(missing_metrics)}")

    report = {
        "episode": data["episode"],
        "mode": "ACTUAL",
        "window": data["window"],
        "source": data.get("source", "UNSET"),
        "plays": plays,
        "vs_median": round(mult, 2),
        "metrics": {k: data.get(k) for k in ("share_k", "comment_k", "bounce_2s", "completion_rate", "like_fav_follower_k")},
        "missing_metrics": missing_metrics,
        "percentiles": {
            "plays": p_plays,
            "share_k": p_share,
            "comment_k": p_comm,
            "bounce_inv": p_bounce_inv,
            "retain": p_retain,
        },
        "actual_score": total,
        "grade": grade,
        "layer_diagnosis": layers,
        "flags": flags,
        "baseline_n": base.get("n_works", len(works)),
        "immutable": False,
    }
    out = Path(args.out) if args.out else Path(f"actuals/{data['episode']}.json")
    if args.stdout_only:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf-8")
        print(f"actual {data['episode']}: score={total} grade={grade} ({data['window']}) -> {out}")


# ---------- report ----------

def cmd_report(args):
    _, weights, dim_names = load_rubric(args.rubric)
    pred = load_json(args.prediction)
    if pred.get("mode") != "PREDICT":
        die(f"not a PREDICT file: {args.prediction}")
    dim_scores = pred.get("dimension_scores") or {}
    rationale = pred.get("dimension_rationale") or {}
    pred_weights = pred.get("weights") if isinstance(pred.get("weights"), dict) else weights
    ordered_dims = list(pred_weights.keys())
    missing_dims = [k for k in ordered_dims if k not in dim_scores]

    lines = [
        f"# {pred['episode']} 爆款预评分（laohan-pingfen {pred.get('rubric_version', '?')}）",
        "",
        f"**总分 {pred['total']}/100 · 档位 {pred['grade']}** · 评分时间 {pred.get('created_at', '?')}（发布前锁定不可改）",
        "",
    ]
    if missing_dims:
        lines += [
            f"**⚠ 部分评分（非正式）**：缺 {len(missing_dims)} 个维度（{'、'.join(missing_dims)}），不纳入正式校准。",
            "",
        ]
    if pred.get("predicted_plays_anchor"):
        lines += [f"- 播放预期锚：{pred['predicted_plays_anchor']}", ""]

    def cell(k):
        return str(rationale.get(k) or "").replace("|", "\\|").replace("\n", " ").strip() or "—（未记录理由）"

    lines += ["| 维度 | 得分 | 一句话依据 |", "|---|---|---|"]
    for k in ordered_dims:
        if k in dim_scores:
            label = dim_names.get(k, DEFAULT_DIM_NAMES.get(k, k))
            lines.append(f"| {label}（{k}） | {dim_scores[k]}/5 | {cell(k)} |")

    lacking = [k for k in dim_scores if not rationale.get(k)]
    if lacking:
        lines += ["", f"**⚠ 依据缺失**：{len(lacking)} 个维度未记录一句话理由（{'、'.join(lacking)}）。"]
    if pred.get("env_risk"):
        lines += ["", f"**⚠ 环境风险**：{pred['env_risk']}"]
    if pred.get("notes"):
        lines += ["", f"备注：{pred['notes']}"]
    lines += ["", "---", "发布后 48h 主判、7d 终判并执行校准；若高估 ≥ 2 档，请同步做「吸引错了谁」评论错位归因。"]

    text = "\n".join(lines) + "\n"
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(text, "utf-8")
        print(f"report -> {args.out}")
    else:
        print(text)


# ---------- calibrate / backtest ----------

def spearman(xs, ys):
    if len(xs) < 2:
        return 0.0

    def ranks(v):
        order = sorted(range(len(v)), key=lambda i: v[i])
        r = [0.0] * len(v)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and v[order[j + 1]] == v[order[i]]:
                j += 1
            avg = (i + j) / 2.0 + 1.0
            for k in range(i, j + 1):
                r[order[k]] = avg
            i = j + 1
        return r

    rx, ry = ranks(xs), ranks(ys)
    n = len(xs)
    mx, my = sum(rx) / n, sum(ry) / n
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry))
    return round(num / den, 3) if den else 0.0


def cmd_calibrate(args):
    _, weights, _ = load_rubric(args.rubric)
    pdir, adir = Path(args.predictions), Path(args.actuals)
    pairs = []
    skipped_partial = []
    skipped_invalid = []
    log_plays_list = []

    for pf in sorted(pdir.glob("*.json")):
        af = adir / pf.name
        if not af.is_file():
            continue
        pred, act = load_json(pf), load_json(af)
        dims = pred.get("dimension_scores") if isinstance(pred, dict) else None
        dims = dims if isinstance(dims, dict) else {}

        if set(weights) - set(dims):
            skipped_partial.append(pf.stem)
            continue
        bad = dimension_score_error(dims, weights)
        if bad:
            skipped_invalid.append({"episode": pf.stem, "reason": bad})
            continue
        act_plays = act.get("plays") if isinstance(act, dict) else None
        if isinstance(act_plays, bool) or not isinstance(act_plays, (int, float)) or not math.isfinite(act_plays) or act_plays < 1:
            skipped_invalid.append({"episode": pf.stem, "reason": f"invalid actual plays: {act_plays!r}"})
            continue

        # 复算总分与档位，防止文件内手改总分污染校准
        recomputed_total = compose_total(dims, weights)
        recomputed_grade = score_to_grade(recomputed_total)
        stored_total = pred.get("total")
        consistent = (
            isinstance(stored_total, (int, float))
            and not isinstance(stored_total, bool)
            and abs(stored_total - recomputed_total) <= 0.05
            and pred.get("grade") == recomputed_grade
        )
        pred_total = stored_total if consistent else recomputed_total
        pred_grade = pred["grade"] if consistent else recomputed_grade

        gap = grade_gap(pred_grade, act["grade"])
        verdict = "CALIBRATED" if gap == 0 else ("OVERESTIMATED" if gap > 0 else "UNDERESTIMATED")

        # 若高估 >= 2 档，输出被数据证伪的高分维度线索（得分 >= 4 且对应层为「弱」）
        suspect_dims = []
        if gap >= 2 and isinstance(act.get("layer_diagnosis"), dict):
            layers = act["layer_diagnosis"]
            mapping = {
                "入口(2s跳出)": ("T1", "T4", "F3"),
                "裂变(千播转)": ("F1", "F2"),
                "互动(千播评)": ("R1", "R2"),
            }
            for layer_key, dkeys in mapping.items():
                if layers.get(layer_key) == "弱":
                    for dk in dkeys:
                        if dk in dims and dims[dk] >= 4:
                            suspect_dims.append({"dim": dk, "score": dims[dk], "weak_layer": layer_key})

        pairs.append({
            "episode": pf.stem,
            "pred_total": pred_total,
            "pred_grade": pred_grade,
            "total_source": "STORED" if consistent else "RECOMPUTED",
            "actual_grade": act["grade"],
            "actual_plays": act_plays,
            "gap": gap,
            "verdict": verdict,
            "attribution_required": abs(gap) >= 2,
            "suspect_dims": suspect_dims,
        })
        log_plays_list.append(math.log(act_plays))

    if not pairs:
        die(f"no complete-dimension prediction+actual pairs found (skipped partial: {skipped_partial}; skipped invalid: {skipped_invalid})")

    n_cal = sum(1 for p in pairs if p["verdict"] == "CALIBRATED")
    rho = spearman([p["pred_total"] for p in pairs], log_plays_list)
    out = {
        "generated_at": args.created_at or now_iso(),
        "n_pairs": len(pairs),
        "pairs": pairs,
        "skipped_partial": skipped_partial,
        "skipped_invalid": skipped_invalid,
        "calibrated_rate": round(n_cal / len(pairs), 3),
        "spearman_pred_vs_logplays": rho,
        "attribution_backlog": [p["episode"] for p in pairs if p["attribution_required"]],
    }
    if args.log:
        log_path = Path(args.log)
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(out, ensure_ascii=False) + "\n")
    print(json.dumps(out, ensure_ascii=False, indent=2))


def cmd_backtest(args):
    _, weights, _ = load_rubric(args.rubric)
    rows_in = load_json(args.data)
    if not isinstance(rows_in, list):
        die(f"backtest data must be a JSON list, got {type(rows_in).__name__}")
    data_dir = Path(args.data).parent
    rows = []
    totals = []
    seen_episodes, seen_files = set(), {}

    for idx, r in enumerate(rows_in):
        if not isinstance(r, dict) or not isinstance(r.get("episode"), str) or not r["episode"].strip():
            die(f"ROW_EPISODE_INVALID: backtest row {idx + 1} must be a JSON object with a non-empty string episode")
        ep = r["episode"]
        if ep in seen_episodes:
            die(f"DUPLICATE_EPISODE: backtest row {ep} appears more than once; each episode counts once")
        seen_episodes.add(ep)
        if "log_plays" not in r:
            die(f"ROW_FIELD_MISSING: backtest row {ep} missing log_plays")
        log_plays = valid_number(r["log_plays"], f"backtest {ep} log_plays")

        if args.exploratory:
            if "total" not in r:
                die(f"ROW_FIELD_MISSING: backtest row {ep} missing total")
            total = valid_number(r["total"], f"backtest {ep} total", lo=0, hi=100)
        else:
            if "prediction" not in r:
                die(f"backtest row {ep} has no prediction: point each row at predictions/<EP>.json, or pass --exploratory")
            raw_path = r["prediction"]
            if not isinstance(raw_path, str) or not raw_path.strip():
                die(f"PREDICTION_PATH_INVALID: backtest row {ep} prediction must be a non-empty path string")
            pf = Path(raw_path)
            if not pf.is_absolute():
                pf = data_dir / pf
            if not pf.is_file():
                die(f"PREDICTION_FILE_NOT_FOUND: backtest row {ep}: prediction file not found: {pf}")
            file_key = str(pf.resolve())
            if file_key in seen_files:
                die(f"DUPLICATE_PREDICTION_FILE: backtest row {ep} reuses the prediction file already used by row {seen_files[file_key]}")
            pred = load_json(pf)
            bad = None if isinstance(pred, dict) else f"prediction must be a JSON object, got {type(pred).__name__}"
            if bad is None and pred.get("mode", "PREDICT") != "PREDICT":
                bad = f"prediction mode is not PREDICT"
            if bad is None:
                bad = dimension_score_error(pred.get("dimension_scores"), weights)
            if bad:
                die(f"backtest row {ep}: prediction {pf} is invalid ({bad})")
            if pred.get("episode") != ep:
                die(f"PREDICTION_EPISODE_MISMATCH: backtest row {ep} points at a prediction file with a different episode")
            seen_files[file_key] = ep

            total = compose_total(pred["dimension_scores"], weights)
            stored = pred.get("total")
            stored = stored if isinstance(stored, (int, float)) and not isinstance(stored, bool) and math.isfinite(stored) else None
            consistent = stored is not None and abs(stored - total) <= 0.05 and pred.get("grade") == score_to_grade(total)
            totals.append({
                "episode": ep,
                "total": total,
                "stored_total": stored,
                "total_source": "STORED" if consistent else "RECOMPUTED",
            })

        rows.append({"episode": ep, "total": total, "log_plays": log_plays})

    if len(rows) < 4:
        die("backtest needs >=4 rows")
    episodes = [r["episode"] for r in rows]
    if args.expect_top not in episodes or args.expect_bottom not in episodes:
        die("expect-top/expect-bottom episode not in backtest rows")

    rho = spearman([r["total"] for r in rows], [r["log_plays"] for r in rows])
    best = max(rows, key=lambda r: r["total"])
    worst = min(rows, key=lambda r: r["total"])
    expect_top_total = next(r["total"] for r in rows if r["episode"] == args.expect_top)
    expect_bot_total = next(r["total"] for r in rows if r["episode"] == args.expect_bottom)
    top_ok = (
        best["episode"] == args.expect_top
        or ((best["total"] - expect_top_total) <= args.tolerance and score_to_grade(best["total"]) == score_to_grade(expect_top_total))
    )
    bottom_ok = (
        worst["episode"] == args.expect_bottom
        or ((expect_bot_total - worst["total"]) <= args.tolerance and score_to_grade(worst["total"]) == score_to_grade(expect_bot_total))
    )
    out = {"spearman": rho, "top": best["episode"], "bottom": worst["episode"], "tolerance": args.tolerance}
    if args.exploratory:
        out.update({
            "mode": "EXPLORATORY",
            "formal": False,
            "pass": None,
            "notice": "探索性：三字段汇总不含维度分证据，不构成正式回测通过",
        })
    else:
        out.update({"mode": "BACKTEST", "formal": True, "pass": rho > 0 and top_ok and bottom_ok})
        if any(t["total_source"] == "RECOMPUTED" for t in totals):
            out["totals"] = totals
            out["notice"] = "部分预测文件总分与当前 rubric 复算不一致，正式回测已采用复算值（RECOMPUTED）"
    print(json.dumps(out, ensure_ascii=False, indent=2))


def main():
    ap = argparse.ArgumentParser(description="laohan-pingfen deterministic scorer")
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("baseline")
    b.add_argument("--snapshot", required=True)
    b.add_argument("--out", required=True)
    b.set_defaults(fn=cmd_baseline)

    s = sub.add_parser("score")
    s.add_argument("--episode", required=True)
    s.add_argument("--dims", required=True)
    s.add_argument("--rubric", help="可选外置 rubric JSON 文件路径")
    s.add_argument("--rubric-version", help="覆盖 rubric 版本号")
    s.add_argument("--created-at")
    s.add_argument("--notes")
    s.add_argument("--rationale")
    s.add_argument("--out")
    s.add_argument("--allow-missing", action="store_true")
    s.add_argument("--stdout-only", action="store_true")
    s.set_defaults(fn=cmd_score)

    a = sub.add_parser("actual")
    a.add_argument("--data", required=True)
    a.add_argument("--baseline", required=True)
    a.add_argument("--out")
    a.add_argument("--stdout-only", action="store_true")
    a.set_defaults(fn=cmd_actual)

    rp = sub.add_parser("report")
    rp.add_argument("--prediction", required=True)
    rp.add_argument("--rubric", help="可选外置 rubric JSON（用于自定义维度中文名）")
    rp.add_argument("--out")
    rp.set_defaults(fn=cmd_report)

    c = sub.add_parser("calibrate")
    c.add_argument("--predictions", default="predictions")
    c.add_argument("--actuals", default="actuals")
    c.add_argument("--rubric", help="可选外置 rubric JSON")
    c.add_argument("--log", help="可选追加写入 calibration-log.jsonl 路径")
    c.add_argument("--created-at")
    c.set_defaults(fn=cmd_calibrate)

    t = sub.add_parser("backtest")
    t.add_argument("--data", required=True)
    t.add_argument("--expect-top", required=True)
    t.add_argument("--expect-bottom", required=True)
    t.add_argument("--rubric", help="可选外置 rubric JSON")
    t.add_argument("--tolerance", type=float, default=2.0)
    t.add_argument("--exploratory", action="store_true")
    t.set_defaults(fn=cmd_backtest)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
