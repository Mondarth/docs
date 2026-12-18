---
title: Probe
# Every directive and role mystmd knows, and the Markdown it reads, for tests/coverage.test.ts: each node type mystmd
# writes for them must be in src/coverage.ts. Its unknown directive and role are deliberate.
abbreviations:
  MyST: Markedly Structured Text
---

# Heading

Para *em* **strong** `code` [link](https://x.org) <https://y.org> ![img](sample.svg)
line\
break [ref link][r] and ![ref img][i]

[r]: https://z.org
[i]: sample.svg

> quote

---

- a
- [ ] task
- [x] done

1. one

| a | b |
|:--|--:|
| 1 | 2 |

Term
: Def

Footnote[^n].

[^n]: Note.

$x^2$ and

$$
y = mx
$$ (eq1)

% a comment

+++ {"k": 1}

Block break above. ~~strike~~ MyST.

<span>inline html</span>

<div>block html</div>

(lbl)=
Labelled paragraph.

```{admonition} T
:class: tip
x
```
```{attention}
x
```
```{caution}
x
```
```{danger}
x
```
```{error}
x
```
```{hint}
x
```
```{important}
x
```
```{note}
x
```
```{seealso}
x
```
```{tip}
x
```
```{warning}
x
```
```{aside}
x
```
```{margin}
x
```
```{sidebar} T
x
```
```{topic} T
x
```
```{epigraph}
x
```
```{pull-quote}
x
```
```{blockquote}
x
```
```{code} python
:linenos:
:caption: C
:label: codel
:emphasize-lines: 1
print(1)
```
```{code-cell} python
print(2)
```
```{literalinclude} inc.md
```
```{include} inc.md
```
```{dropdown} D
x
```
```{figure} sample.svg
:label: fig1

Cap
```
```{image} sample.svg
:alt: a
:align: center
```
```{iframe} https://www.youtube.com/embed/x
```
```{table} T
| a |
|---|
| 1 |
```
```{list-table} L
:header-rows: 1
* - a
* - 1
```
```{csv-table} C
:header-rows: 1
a,b
1,2
```
```{glossary}
Gterm
: Gdef
```
```{math}
:label: m1
a = b
```
```{mermaid}
graph LR; a-->b
```
```{raw} html
<b>raw</b>
```
```{raw:latex}
\x
```
```{raw:typst}
x
```
```{div}
:class: c
x
```
```{toc}
```
```{index} single: idx
```
```{genindex}
```
```{bibliography}
```
```{card} Title
:header: Head
:footer: Foot
Body
```
````{grid} 2
```{grid-item}
g
```
```{grid-item-card} GC
x
```
````
````{tab-set}
```{tab-item} A
a
```
```{tab-item} B
b
```
````
```{prf:theorem} Th
:label: th1
x
```
```{exercise}
:label: ex1
x
```
```{solution} ex1
y
```
```{embed} #lbl
```
```{anywidget} https://x.org/w.js
```
```{unknownthing}
x
```

Roles: {abbr}`HTML (HyperText)` {chem}`H2O` {cite}`k` {cite:p}`k` {cite:t}`k` {del}`d` {math}`x` {ref}`target` {numref}`fig1` {eq}`eq1` {doc}`other` {download}`t.csv` {index}`idx2` {term}`Gterm` {si}`5 <\metre>` {eval}`1+1` {sc}`sc` {sub}`s` {sup}`s` {u}`u` {kbd}`k` {span}`sp` {button}`B <https://x.org>` {prf:ref}`th1` {raw:latex}`\x` [](#codel) [](#target) @k {unknownrole}`x`.
