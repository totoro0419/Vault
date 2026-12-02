#!/usr/bin/env python3
"""Validate the Vault classification and verify or regenerate its derived views."""

import argparse
from collections import Counter
import csv
import hashlib
import io
import json
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "classification"
SOURCE_LABELS = {"basic": "基本語", "main": "本編"}
FIELDS = (
    "source",
    "source_id",
    "headword",
    "part_of_speech",
    "major_category",
    "minor_category",
    "secondary_categories",
    "vault_order",
    "category_order",
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def original_entries(taxonomy):
    sources = taxonomy["sources"]
    require(
        Counter(source["id"] for source in sources) == Counter(SOURCE_LABELS.keys()),
        "Invalid source IDs",
    )
    require(
        {(s["id"], s["path"], s["id_type"]) for s in sources}
        == {
            ("main", "data/wordlist.txt", "line_number"),
            ("basic", "data/basic_wordlist.txt", "tsv_id"),
        },
        "Unexpected source path or ID format",
    )
    entries = {}
    for source in sources:
        name = source["id"]
        raw = (ROOT / source["path"]).read_bytes()
        require(
            hashlib.sha256(raw).hexdigest() == source["sha256"],
            f"Original data changed: {source['path']}",
        )
        for line_number, line in enumerate(raw.decode("utf-8").splitlines(), 1):
            if source["id_type"] == "tsv_id":
                raw_id, word = line.split("\t", 1)
                source_id = int(raw_id)
                require(source_id == line_number, f"Unexpected basic ID: {raw_id}")
            else:
                source_id, word = line_number, line
            key = (name, source_id)
            require(key not in entries and bool(word), f"Invalid original entry: {key}")
            entries[key] = word
    return entries


def category_paths(taxonomy):
    require(taxonomy["schema_version"] == 1, "Unsupported taxonomy version")
    parts, groups, paths = set(), set(), {}
    for part in taxonomy["parts_of_speech"]:
        part_id = part["id"]
        require(part_id not in parts and part["label"] and part["groups"], f"Invalid POS: {part_id}")
        parts.add(part_id)
        for group in part["groups"]:
            group_id = group["id"]
            require(
                group_id not in groups and group["label"] and group["categories"],
                f"Invalid major category: {group_id}",
            )
            groups.add(group_id)
            for category in group["categories"]:
                code = category["id"]
                require(code not in paths and category["label"], f"Invalid minor category: {code}")
                paths[code] = (part_id, group_id)
    return paths


def validate(taxonomy, rows):
    originals = original_entries(taxonomy)
    paths = category_paths(taxonomy)
    category_rank = {code: rank for rank, code in enumerate(paths)}
    seen = set()
    member_counts = Counter()
    previous_rank = -1

    require(len(rows) == len(originals), f"Expected {len(originals)} entries, got {len(rows)}")
    for display_order, row in enumerate(rows, 1):
        require(set(row) == set(FIELDS), f"Unexpected data fields at row {display_order}")
        require(type(row["source_id"]) is int, f"Non-integer ID at row {display_order}")
        key = (row["source"], row["source_id"])
        require(key in originals, f"Unknown source and ID: {key}")
        require(key not in seen, f"Duplicate entry: {key}")
        require(row["headword"] == originals[key], f"Spelling changed: {key}")
        seen.add(key)

        code = row["minor_category"]
        require(
            paths.get(code) == (row["part_of_speech"], row["major_category"]),
            f"Invalid primary classification: {key}",
        )
        secondary = row["secondary_categories"]
        require(
            isinstance(secondary, list) and all(tag in paths and tag != code for tag in secondary),
            f"Invalid secondary classification: {key}",
        )
        require(
            secondary == sorted(set(secondary), key=category_rank.__getitem__),
            f"Duplicate or unordered secondary classifications: {key}",
        )
        require(
            type(row["vault_order"]) is int and row["vault_order"] == display_order,
            f"Non-consecutive Vault order: {key}",
        )
        require(category_rank[code] >= previous_rank, f"Out-of-order category: {key}")
        previous_rank = category_rank[code]

        member_counts[code] += 1
        require(
            type(row["category_order"]) is int and row["category_order"] == member_counts[code],
            f"Non-consecutive category order: {key}",
        )
    require(seen == originals.keys(), "Some original entries are missing")
    used_categories = member_counts.keys() | {tag for row in rows for tag in row["secondary_categories"]}
    require(used_categories == paths.keys(), "Taxonomy contains unused categories")


def vocabulary_csv(rows):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=FIELDS, lineterminator="\n")
    writer.writeheader()
    for row in rows:
        writer.writerow(row | {"secondary_categories": "|".join(row["secondary_categories"])})
    return output.getvalue()


def vocabulary_markdown(taxonomy, rows):
    entries = {}
    for row in rows:
        entries.setdefault(row["minor_category"], []).append(row)
    lines = [
        "# Vault 全収録語一覧",
        "",
        f"全{len(rows):,}件をVault独自順で掲載しています。数字はVault通し順と原本IDです。",
        "分類の定義とデータの使い方は[分類基準](./README.md)を参照してください。",
        "",
    ]
    for part in taxonomy["parts_of_speech"]:
        lines.extend((f"## {part['label']}", ""))
        for group in part["groups"]:
            lines.extend((f"### {group['label']}", ""))
            for category in group["categories"]:
                code = category["id"]
                members = entries.get(code, ())
                lines.extend((f"#### {category['label']}（{len(members)}件）", ""))
                if not members:
                    lines.extend(("副分類にのみ使用。", ""))
                    continue
                lines.extend(("| Vault順 | 単語 | 原本区分 | 原本ID |", "| ---: | --- | --- | ---: |"))
                for row in members:
                    lines.append(
                        f"| {row['vault_order']} | {row['headword']} | "
                        f"{SOURCE_LABELS[row['source']]} | {row['source_id']} |"
                    )
                lines.append("")
    return "\n".join(lines)


def report_markdown(taxonomy, rows):
    primary = Counter((row["minor_category"], row["source"]) for row in rows)
    secondary = Counter(tag for row in rows for tag in row["secondary_categories"])
    totals = Counter(row["source"] for row in rows)
    paths = category_paths(taxonomy)
    part_count = len(taxonomy["parts_of_speech"])
    major_count = sum(len(part["groups"]) for part in taxonomy["parts_of_speech"])
    shared = sum(bool(primary[code, "basic"] and primary[code, "main"]) for code in paths)
    primary_count = len({code for code, _ in primary})
    with_secondary = sum(bool(row["secondary_categories"]) for row in rows)
    lines = [
        "# 分類件数・検証結果",
        "",
        "| 対象 | 件数 |",
        "| --- | ---: |",
        f"| 基本語 | {totals['basic']:,} |",
        f"| 本編 | {totals['main']:,} |",
        f"| 主分類済み合計 | {len(rows):,} |",
        "| 未分類・欠落・収録項目の重複 | 0 |",
        "| 原本とのID・表記不一致 | 0 |",
        f"| 分類体系 | {part_count}品詞・{major_count}大分類・{len(paths)}小分類 |",
        f"| 主分類で使用する小分類 | {primary_count} |",
        f"| 基本語・本編の両方が主分類にある小分類 | {shared} |",
        f"| 副分類を持つ収録項目 | {with_secondary:,} |",
        f"| 副分類の所属件数 | {sum(secondary.values()):,} |",
        "",
        "原本のSHA-256と全ID・全表記、分類ツリー、主・副分類の参照先、",
        "Vaultおよび分類内の連番、CSVとMarkdownの一致をスクリプトで検証します。",
        "分類の意味や学びやすさは分類表を見直して調整し、件数検証と区別しています。",
        "",
        "## 小分類別の件数",
        "",
        "| 品詞 | 大分類 | 小分類 | ID | 基本語 | 本編 | 主分類計 | 副分類 |",
        "| --- | --- | --- | --- | ---: | ---: | ---: | ---: |",
    ]
    for part in taxonomy["parts_of_speech"]:
        for group in part["groups"]:
            for category in group["categories"]:
                code = category["id"]
                basic, main = primary[code, "basic"], primary[code, "main"]
                lines.append(
                    f"| {part['label']} | {group['label']} | {category['label']} | "
                    f"`{code}` | {basic} | {main} | {basic + main} | {secondary[code]} |"
                )
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-views", action="store_true", help="Regenerate CSV and Markdown views")
    args = parser.parse_args()

    taxonomy = json.loads((DATA / "taxonomy.json").read_text(encoding="utf-8"))
    rows = json.loads((DATA / "vocabulary.json").read_text(encoding="utf-8"))
    validate(taxonomy, rows)

    views = {
        "vocabulary.csv": vocabulary_csv(rows),
        "VOCABULARY.md": vocabulary_markdown(taxonomy, rows),
        "VALIDATION.md": report_markdown(taxonomy, rows),
    }
    for name, text in views.items():
        path = DATA / name
        expected = text.encode("utf-8")
        if args.write_views:
            path.write_bytes(expected)
        require(path.read_bytes() == expected, f"Generated view differs: {name}")
    counts = Counter(row["source"] for row in rows)
    print(f"PASS: {len(rows):,} entries ({counts['basic']} basic, {counts['main']} main)")
    print(f"PASS: {len(category_paths(taxonomy))} categories and all derived views")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"FAIL: {error}")
