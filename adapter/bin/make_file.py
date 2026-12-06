#!/usr/bin/env python3
"""Wrapper gọi file_maker.make_file của repo 2anh (dựng docx/pptx/xlsx/pdf/md).

Dùng bởi adapter khi công cụ zalo_make_file được duyệt mở (hiện ĐANG TẮT).
Không import package zalo_tools theo đường thường — __init__.py của nó kéo
theo Hermes core (không có trên VM này) — mà nạp file_maker.py trực tiếp
bằng importlib, chỉ cần reply_style.py cùng thư mục (chỉ dùng stdlib).

Cách dùng: python3 bin/make_file.py <file-json-args>
  args: {"format": "docx|pptx|xlsx|pdf|md", "title": "...", "directory": "/tmp/...",
         "filename": "...", "content": "...", "slides": [...], "sheets": [...]}
In ra stdout một dòng JSON: {"path": "/tmp/.../ten-tep.docx"} hoặc {"error": "..."}.
Thoát 0 khi tạo được, 1 khi lỗi. Không in secret, không gửi gì lên Zalo.
"""
import json
import os
import sys
import types
from pathlib import Path

REPO = Path(os.environ.get("ZALO_SIDECAR_DIR") or Path.home() / "workspace" / "tools" / "repos" / "2anh-zalo-bot")
TOOLS_DIR = REPO / "hermes-plugin" / "zalo_tools"


def load_file_maker():
    import importlib.util

    parent = types.ModuleType("zalo_tools")
    parent.__path__ = [str(TOOLS_DIR)]
    sys.modules["zalo_tools"] = parent
    spec = importlib.util.spec_from_file_location("zalo_tools.file_maker", TOOLS_DIR / "file_maker.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["zalo_tools.file_maker"] = mod
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    try:
        args = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    except Exception as exc:
        print(json.dumps({"error": f"khong doc duoc args: {exc}"}, ensure_ascii=False))
        return 1
    try:
        fm = load_file_maker()
        path = fm.make_file(
            args.get("format"),
            args.get("title") or "",
            directory=args.get("directory") or "",
            filename=args.get("filename"),
            content=args.get("content"),
            slides=args.get("slides"),
            sheets=args.get("sheets"),
        )
        print(json.dumps({"path": str(path)}, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(json.dumps({"error": str(exc) or type(exc).__name__}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
