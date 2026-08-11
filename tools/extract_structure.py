#!/usr/bin/env python3
"""
Structural extractor for 2-column RPG PDFs.

Reads a layout profile (JSON) describing font roles and page geometry,
then emits a heading tree with body text attached to each node.

Nothing about any specific book is hardcoded here. Point it at a
different profile to handle a different layout.

Usage:
    python3 extract_structure.py <book.pdf> <profile.json> [--outline]
"""

import json
import sys
from dataclasses import dataclass, field

import pymupdf


# ---------- profile matching ----------

def _matches(span, rule):
    font = span["font"].split("+")[-1]
    if "font_contains" in rule:
        if not any(f in font for f in rule["font_contains"]):
            return False
    if "size_range" in rule:
        lo, hi = rule["size_range"]
        if not (lo <= span["size"] <= hi):
            return False
    return True


def classify(span, profile):
    """Return the role name for a span, or None if unclassified."""
    # Order matters: decorative and sidebar are checked before body so
    # that small-point and dingbat text never falls through into prose.
    for role in ("decorative", "heading", "emphasis", "body", "sidebar"):
        rule = profile["roles"].get(role)
        if rule and _matches(span, rule["match"]):
            return role
    return None


def heading_level(size, profile):
    for spec in profile["roles"]["heading"]["levels"]:
        if size >= spec["min_size"]:
            return spec["level"]
    return 99


# ---------- column-aware line ordering ----------

@dataclass
class Line:
    text: str
    role: str
    size: float
    page: int
    column: int
    y: float


def read_lines(doc, profile):
    """Yield lines in true reading order: left column fully, then right."""
    split_x = profile["page"]["column_split_x"]
    top = profile["page"]["margins"]["top"]
    bottom = profile["page"]["height"] - profile["page"]["margins"]["bottom"]

    for pno in range(doc.page_count):
        page_lines = []
        for block in doc[pno].get_text("dict")["blocks"]:
            if block["type"] != 0:
                continue
            for line in block["lines"]:
                spans = [s for s in line["spans"] if s["text"].strip()]
                if not spans:
                    continue

                y = line["bbox"][1]
                if not (top <= y <= bottom):
                    continue  # running heads / folios

                roles = [classify(s, profile) for s in spans]
                kept = [(s, r) for s, r in zip(spans, roles)
                        if r and r != "decorative"]
                if not kept:
                    continue

                # A line's role is that of its dominant span by char count.
                tally = {}
                for s, r in kept:
                    tally[r] = tally.get(r, 0) + len(s["text"].strip())
                role = max(tally, key=tally.get)
                if role == "emphasis":
                    role = "body"  # inline bold/italic is still prose

                text = "".join(s["text"] for s, _ in kept)
                size = max(s["size"] for s, _ in kept)
                column = 0 if line["bbox"][0] < split_x else 1
                page_lines.append(Line(text, role, size, pno + 1, column, y))

        page_lines.sort(key=lambda l: (l.column, l.y))
        yield from page_lines


# ---------- tree assembly ----------

@dataclass
class Node:
    title: str
    level: int
    page: int
    body: list = field(default_factory=list)
    sidebars: list = field(default_factory=list)
    children: list = field(default_factory=list)

    def to_dict(self):
        return {
            "title": self.title,
            "level": self.level,
            "page": self.page,
            "body": " ".join(self.body).strip(),
            "sidebars": [s.strip() for s in self.sidebars if s.strip()],
            "children": [c.to_dict() for c in self.children],
        }


def build_tree(lines, profile):
    root = Node("__root__", 0, 0)
    stack = [root]

    for ln in lines:
        if ln.role == "heading":
            lvl = heading_level(ln.size, profile)
            title = ln.text.strip()

            # Consecutive heading lines at the same level are a wrapped
            # multi-line title, not two separate sections.
            top = stack[-1]
            if top.level == lvl and not top.body and not top.children:
                top.title = (top.title + " " + title).strip()
                continue

            while len(stack) > 1 and stack[-1].level >= lvl:
                stack.pop()
            node = Node(title, lvl, ln.page)
            stack[-1].children.append(node)
            stack.append(node)

        elif ln.role == "body":
            stack[-1].body.append(ln.text.strip())
        elif ln.role == "sidebar":
            stack[-1].sidebars.append(ln.text.strip())

    return root


def print_outline(node, depth=0):
    for child in node.children:
        bodylen = len(" ".join(child.body))
        bar = "·" * min(bodylen // 220, 24)
        print(f"{'  ' * depth}L{child.level} p{child.page:<3} "
              f"{child.title[:52]:<54}{bodylen:>6}ch {bar}")
        print_outline(child, depth + 1)


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)

    pdf_path, profile_path = sys.argv[1], sys.argv[2]
    profile = json.load(open(profile_path))
    doc = pymupdf.open(pdf_path)

    tree = build_tree(read_lines(doc, profile), profile)

    if "--outline" in sys.argv:
        print_outline(tree)
        n = 0
        stack = [tree]
        while stack:
            cur = stack.pop()
            n += len(cur.children)
            stack.extend(cur.children)
        print(f"\n{n} sections across {doc.page_count} pages")
    else:
        json.dump(tree.to_dict()["children"], sys.stdout, indent=2)


if __name__ == "__main__":
    main()
