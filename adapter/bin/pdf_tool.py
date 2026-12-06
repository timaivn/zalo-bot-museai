#!/usr/bin/env python3
"""Wrapper gọi pdf_tools.run của repo 2anh (PDF sang Word, gộp/tách PDF).

Dùng bởi adapter khi công cụ zalo_pdf được duyệt mở (hiện ĐANG TẮT).
Nạp pdf_tools.py trực tiếp bằng importlib (không qua __init__.py của
package — nó kéo theo Hermes core, không có trên VM này).

YÊU CẦU TRƯỚC KHI MỞ: máy cần thư viện PyMuPDF (pymupdf) và pdf2docx —
hiện CHƯA cài trên VM này, nên wrapper sẽ lỗi rõ tên thư viện thiếu cho
tới khi cài (pip install pymupdf pdf2docx, cần duyệt riêng).

Cách dùng: python3 bin/pdf_tool.py <file-json-args>
  args: {"action": "to_word|merge|split", "files": ["/duong/dan/a.pdf", ...],
         "pages": "1-3, 5", "directory": "/tmp/..."}
  files: chỉ nhận tệp nằm trong ~/workspace (không nhận đường dẫn tuỳ ý).
In ra stdout một dòng JSON: {"path": "/tmp/.../ten-tep.docx"} hoặc {"error": "..."}.
Thoát 0 khi xong, 1 khi lỗi. Không in secret, không gửi gì lên Zalo.
"""
import asyncio
import json
import os
import sys
import types
from pathlib import Path

REPO = Path(os.environ.get("ZALO_SIDECAR_DIR") or Path.home() / "workspace" / "tools" / "repos" / "2anh-zalo-bot")
TOOLS_DIR = REPO / "hermes-plugin" / "zalo_tools"
WORKSPACE = Path.home() / "workspace"


def load_pdf_tools():
    import importlib.util

    parent = types.ModuleType("zalo_tools")
    parent.__path__ = [str(TOOLS_DIR)]
    sys.modules["zalo_tools"] = parent
    spec = importlib.util.spec_from_file_location("zalo_tools.pdf_tools", TOOLS_DIR / "pdf_tools.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["zalo_tools.pdf_tools"] = mod
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    try:
        args = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    except Exception as exc:
        print(json.dumps({"error": f"khong doc duoc args: {exc}"}, ensure_ascii=False))
        return 1
    try:
        files = args.get("files") or []
        if not isinstance(files, list) or not files:
            raise ValueError("can `files` — danh sach duong dan tep PDF trong ~/workspace")
        items = []
        for f in files:
            p = Path(str(f)).expanduser()
            try:
                p.resolve().relative_to(WORKSPACE.resolve())
            except ValueError:
                raise ValueError(f"chi xu ly tep trong ~/workspace, khong nhan '{f}'")
            if not p.is_file():
                raise ValueError(f"khong thay tep '{f}'")
            items.append({"path": str(p), "name": p.name, "mime": "application/pdf"})
        pt = load_pdf_tools()
        picked = pt.pick_pdfs(items, [])
        out = asyncio.run(pt.run(str(args.get("action") or ""), picked, str(args.get("directory") or ""), str(args.get("pages") or "")))
        print(json.dumps({"path": str(out)}, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(json.dumps({"error": str(exc) or type(exc).__name__}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
