#!/usr/bin/env python3
"""Generate the checked-in runtime manifest for the supplied manual recordings."""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path


NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def cell_value(cell: ET.Element, shared_strings: list[str]) -> str:
    value = cell.find("m:v", NS)
    if value is None or value.text is None:
        return ""
    if cell.get("t") == "s":
        return shared_strings[int(value.text)]
    return value.text


def main() -> None:
    source = Path(sys.argv[1])
    output = Path(sys.argv[2])
    with zipfile.ZipFile(source) as archive:
        shared_root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        shared_strings = ["".join(node.text or "" for node in item.findall(".//m:t", NS)) for item in shared_root.findall("m:si", NS)]
        sheet = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))

    entries: list[tuple[str, str]] = []
    seen: set[str] = set()
    for row in sheet.findall(".//m:sheetData/m:row", NS):
        cells = {cell.get("r", "")[0]: cell_value(cell, shared_strings) for cell in row.findall("m:c", NS)}
        recording_id = cells.get("A", "").lower()
        text = cells.get("E", "")
        if not recording_id.startswith(("p0-", "p1-", "p2-")) or not text or text in seen:
            continue
        seen.add(text)
        entries.append((text, recording_id))

    lines = [
        "// Generated from the supplied 汉语语流人工录音清单.xlsx. Do not edit by hand.",
        "export const manualAudioByText: Readonly<Record<string, string>> = {",
    ]
    lines.extend(f'  {text!r}: "/audio/manual/{recording_id}.m4a",' for text, recording_id in entries)
    lines.extend([
        "};",
        "",
        "function normalizeManualAudioText(text: string) {",
        "  return text.replace(/[\\s。！？，、,.!?]/gu, \"\").trim();",
        "}",
        "",
        "export function manualAudioPathForText(text: string): string | undefined {",
        "  const normalized = normalizeManualAudioText(text);",
        "  return Object.entries(manualAudioByText).find(([sourceText]) => normalizeManualAudioText(sourceText) === normalized)?.[1];",
        "}",
        "",
    ])
    output.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
