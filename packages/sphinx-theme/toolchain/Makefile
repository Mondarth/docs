# The documentation's build, as the toolchain image runs it in the set's folder (/docs), through `mondarth-docs`:
#
#   mondarth-docs html       build the HTML into _build/html; warnings fail it, each reported before it stops
#   mondarth-docs livehtml   rebuild, and reload the browser, on every change (port 8000); warnings do not stop it
#   mondarth-docs <builder>  any other Sphinx builder, as `sphinx-build -M <builder>`

SPHINXOPTS    ?= -W --keep-going
SPHINXBUILD   ?= sphinx-build
SOURCEDIR     = .
BUILDDIR      = _build

help:
	@$(SPHINXBUILD) -M help "$(SOURCEDIR)" "$(BUILDDIR)" $(SPHINXOPTS) $(O)

.PHONY: help livehtml

livehtml:
	sphinx-autobuild --host 0.0.0.0 --port 8000 "$(SOURCEDIR)" "$(BUILDDIR)/html" $(O)

# Any other target is a Sphinx builder. The makefile is not in the set's folder, so it is named as no builder is.
%:
	@$(SPHINXBUILD) -M $@ "$(SOURCEDIR)" "$(BUILDDIR)" $(SPHINXOPTS) $(O)
