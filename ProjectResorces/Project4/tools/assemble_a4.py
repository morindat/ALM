#!/usr/bin/env python3
"""
Assemble a single self-contained A4_Main.tex from the split sources.

Every \\input{...} is replaced by the referenced file's contents, recursively,
so the result has no external dependencies and can be pasted into Overleaf.
"""

import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(ROOT, ".."))
INPUT_RE = re.compile(r"\\input\{([^}]+)\}")


def resolve(name):
    """Find the file for an \\input{name} reference."""
    for cand in (name, name + ".tex"):
        for base in (ROOT, os.path.join(ROOT, "figures")):
            p = os.path.join(base, cand)
            if os.path.isfile(p):
                return p
    return None


def expand(path, stack=()):
    if path in stack:
        raise RuntimeError("recursive \\input: " + path)
    with open(path, encoding="utf-8") as fh:
        text = fh.read()

    resolved_here = []

    def repl(match):
        name = match.group(1)
        target = resolve(name)
        if target is None:
            print("  ! leaving unresolved: \\input{%s}" % name)
            return match.group(0)
        resolved_here.append(name)
        body = expand(target, stack + (path,))
        return body.rstrip("\n")

    out = INPUT_RE.sub(repl, text)
    print("  %-28s inlined: %s" % (os.path.basename(path),
                                   ", ".join(resolved_here) or "-"))
    return out


def main():
    main_src = os.path.join(ROOT, "A4_PY.tex")
    print("assembling from", main_src)
    body = expand(main_src)

    header = r"""% =====================================================================
%  A4_Main.tex  --  SELF-CONTAINED single-file build of Assignment 4
%
%  Team PY -- Project 4: Ashoka's Library Management and
%             Book Discovery System
%
%  This file is generated from the split sources (A4_PY.tex, preamble.tex,
%  team.tex, a4_s*.tex, figures/*.tex).  It is fully self-contained: no
%  \input, no external figure files, nothing to upload alongside it.
%  You can paste the whole file into Overleaf and press Recompile.
%
%  HOW TO EDIT
%    - Team name / members / roll numbers / repo: see the "TEAM DETAILS"
%      block in the preamble below (search for: EDIT ME).
%    - Body text: sections run in order 1..9, each introduced by a banner
%      comment naming its former source file (e.g. "a4_s5_6.tex -- sections
%      5 and 6"), so you can jump straight to the part you want.
%    - Diagrams are TikZ pictures inlined in place; they need no image
%      files.
%
%  COMPILE:  pdflatex A4_Main.tex   (run twice for cross-references)
%  Page size: A4, 10pt article, ~18 pages.
% =====================================================================

"""

    # make the "EDIT ME" promise in the header true: mark the team block
    banner_old = (
        "% ============================================================\n"
        "%  team.tex -- EDIT THIS FILE to change team identity.\n"
        "%  Every document in this project reads these values.\n"
        "% ============================================================"
    )
    banner_new = (
        "% =====================================================================\n"
        "%  >>>  E D I T   M E  >>>   TEAM DETAILS\n"
        "%\n"
        "%  Change the values below and the title block, the Section 2 table\n"
        "%  and the page headers all update together.  Anything printed in red\n"
        "%  is a placeholder that must be filled in before submission.\n"
        "% ====================================================================="
    )
    if banner_old in body:
        body = body.replace(banner_old, banner_new)
    else:
        print("  ! team banner not found; EDIT ME marker not inserted")

    out_path = os.path.join(ROOT, "A4_Main.tex")
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(header)
        fh.write(body.rstrip("\n"))
        fh.write("\n")

    lines = body.count("\n") + 1
    print("wrote %s  (%d lines)" % (out_path, lines))


if __name__ == "__main__":
    sys.exit(main())
