#!/usr/bin/env python3
"""检查 docs/apk-reverse/*.md 与仓库根 task.md 的路径引用、位置口径与索引覆盖。

用法：cd 仓库根 && python3 docs/apk-reverse/check-paths.py
退出码：0 = 三类检查全通过；1 = 存在失效引用或口径错误。

三类检查各守一种错误，彼此不替代：
1. 反引号包裹的仓库路径是否存在（PATH_HINT 命中者）——挡断链；
2. 「仓库根 `X`」表述是否与 X 的真实位置一致——挡裸文件名逃过前缀过滤；
3. index.md 是否提及目录内每一份 .md——挡孤儿文档。

第 2、3 类是语义检查，源于一次实测教训：task.md 被误放进
docs/apk-reverse/，而三份文档一致称它在仓库根。守卫要能同时挡住
「表述与位置不符」这两个方向的漂移。
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DOC_DIR = REPO / "docs" / "apk-reverse"

# 反引号内、看起来像路径的 token
TOKEN_RE = re.compile(r"`([^`\n]+)`")
PATH_HINT = re.compile(r"(^|[\s/(])(\.wmtj-re/|docs/apk-reverse/|apk/|out/|out_readable/)")
# 「仓库根 `X`」——X 是不带路径分隔符的文件名
ROOT_CLAIM_RE = re.compile(r"仓库根\s*`([^`\n]+)`")

# 白名单：这些不是仓库内路径，不做存在性检查
WHITELIST_PREFIXES = (
    "/data/local/",          # Android 设备路径
    "/home/swix/Android/",   # 本机 SDK（外部依赖）
    "/home/swix/.",          # 本机 dot 配置（如 ~/.memory 展开）
    "/proc/", "/sys/", "/dev/",
    "$HOME", "${",
)
# 已知合法但磁盘上可变的产物模式（frida-server、URL、§占位符等）
WHITELIST_CONTAINS = ("frida-server", "/data/", "http", "§", "frida-env")
# 示意/通配符路径（规范文档与说明里的占位符），不做存在性检查
PLACEHOLDER_MARKS = ("...", "*", "<", "…", "{")


def looks_like_path(token: str) -> bool:
    if any(p in token for p in WHITELIST_CONTAINS):
        return False
    if any(mark in token for mark in PLACEHOLDER_MARKS):
        return False
    token = token.strip()
    if not token:
        return False
    if token.startswith(WHITELIST_PREFIXES):
        return False
    return bool(PATH_HINT.search(token))


def check_token(token: str) -> tuple[str, bool] | None:
    """返回一个 (清理后的路径, 是否存在) 或 None（跳过）。"""
    t = token.strip()
    # 去掉类似 `path:123` 的行号后缀、`, ` etc
    t = t.split()[0].rstrip(",;:。")
    # 处理 `path:NNN` / `path:NNN-NNN`，含中文破折号 – —
    t = re.sub(r":[0-9]+([–\-—][0-9]+)?$", "", t)
    # 处理 `path#LNN` 锚点
    t = re.sub(r"#L?[0-9]+(-[0-9]+)?$", "", t)
    if not looks_like_path(t):
        return None
    # 相对仓库根解析
    p = REPO / t
    return (t, p.exists())


def check_root_claims(docs: list[Path]) -> tuple[list[tuple[str, int, str]], int]:
    """核对「仓库根 `X`」表述：X 应真的在仓库根，而不是只在文档目录里。

    @param docs - 待扫描的 .md 文件列表
    @returns (问题列表, 检查次数)；纯文件名之外的情况跳过，避免误报带路径的引用
    """
    bad: list[tuple[str, int, str]] = []
    checked = 0
    for doc in docs:
        for lineno, line in enumerate(doc.read_text(encoding="utf-8").splitlines(), 1):
            for m in ROOT_CLAIM_RE.finditer(line):
                name = m.group(1).strip()
                if "/" in name or "\\" in name:
                    continue
                checked += 1
                in_root = (REPO / name).exists()
                in_docs = (DOC_DIR / name).exists()
                if not in_root and in_docs:
                    bad.append((doc.name, lineno, f"标为仓库根，实际在 docs/apk-reverse/: {name}"))
                elif not in_root and not in_docs:
                    bad.append((doc.name, lineno, f"标为仓库根，但两处都不存在: {name}"))
    return bad, checked


def check_index_coverage(docs: list[Path]) -> tuple[list[tuple[str, int, str]], int]:
    """核对 index.md 是否提及目录内每一份 .md（index 自身除外）。

    @param docs - 目录内全部 .md 文件列表
    @returns (问题列表, 检查次数)；index.md 缺失时记为一条问题并返回
    """
    index = DOC_DIR / "index.md"
    if not index.exists():
        return [("index.md", 0, "索引文件本身不存在")], 0
    text = index.read_text(encoding="utf-8")
    bad: list[tuple[str, int, str]] = []
    for doc in docs:
        if doc.name == "index.md":
            continue
        if doc.name not in text:
            bad.append(("index.md", 0, f"索引未提及: {doc.name}"))
    return bad, len(docs) - 1


def main() -> int:
    docs = sorted(DOC_DIR.glob("*.md"))
    # 仓库根的 task.md 是台账本体，纳入路径与位置口径检查；
    # 索引覆盖只管文档目录内的文件，task.md 由「仓库根」表述单独核对。
    root_doc = REPO / "task.md"
    scan_docs = docs + ([root_doc] if root_doc.exists() else [])
    bad: list[tuple[str, int, str]] = []
    checked = 0

    for doc in scan_docs:
        for lineno, line in enumerate(doc.read_text(encoding="utf-8").splitlines(), 1):
            for m in TOKEN_RE.finditer(line):
                res = check_token(m.group(1))
                if res is None:
                    continue
                token, exists = res
                checked += 1
                if not exists:
                    bad.append((doc.name, lineno, f"路径不存在: {token}"))

    root_bad, root_checked = check_root_claims(scan_docs)
    index_bad, index_checked = check_index_coverage(docs)
    bad += root_bad + index_bad
    checked += root_checked + index_checked

    print(f"扫描 {len(scan_docs)} 份文档，检查 {checked} 处引用（路径 + 位置口径 + 索引覆盖）")
    if not bad:
        print("OK：路径引用均存在，位置口径一致，索引无孤儿文档")
        return 0
    print(f"发现 {len(bad)} 处问题：")
    for name, lineno, msg in bad:
        where = f"{name}:{lineno}" if lineno else name
        print(f"  {where}  {msg}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
