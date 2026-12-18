# ExcaliDrawio — 安装包构建入口
#
# Tauri 的安装包依赖目标系统的原生工具链：Linux 无法直接产出 Windows/macOS 安装包。
# `make installers` 会按当前系统选择对应格式；目标系统不匹配时会给出明确错误。

SHELL := /bin/sh

NPM ?= npm
CARGO ?= cargo
NODE ?= node

UNAME_S := $(shell uname -s 2>/dev/null || echo unknown)
ifeq ($(OS),Windows_NT)
HOST_OS := windows
else ifeq ($(UNAME_S),Linux)
HOST_OS := linux
else ifeq ($(UNAME_S),Darwin)
HOST_OS := macos
else ifneq (,$(filter MINGW% MSYS% CYGWIN%,$(UNAME_S)))
HOST_OS := windows
else
HOST_OS := $(UNAME_S)
endif

HOST_ARCH := $(shell uname -m 2>/dev/null || echo unknown)
BUNDLE_DIR := src-tauri/target/release/bundle
DRAWIO_SUBMODULE := vendor/drawio

ifeq ($(HOST_OS),linux)
HOST_BUNDLES := deb rpm appimage
else ifeq ($(HOST_OS),windows)
HOST_BUNDLES := nsis msi
else ifeq ($(HOST_OS),macos)
HOST_BUNDLES := app dmg
else
HOST_BUNDLES :=
endif

.DEFAULT_GOAL := help
.PHONY: help info deps dev test build-frontend installers set-version \
	submodule-init submodule-update submodule-pull submodule-status sync-drawio \
	linux windows macos \
	linux-deb linux-rpm linux-appimage windows-nsis windows-msi macos-app macos-dmg \
	deb rpm appimage nsis msi app dmg artifacts clean

define check_node_deps
	@test -d node_modules/@tauri-apps/cli || { \
		echo "缺少前端依赖，请先运行：make deps" >&2; \
		exit 1; \
	}
endef

# $(1): 目标系统  $(2): 显示名称  $(3): 提示中的系统名称
define check_host
	@if [ "$(HOST_OS)" != "$(1)" ]; then \
		echo "错误：$(2) 安装包需要在 $(3) 上构建，当前系统为 $(HOST_OS)。" >&2; \
		echo "Tauri 安装包依赖目标系统的原生工具链，请在 $(3) 或对应 CI runner 上执行该目标。" >&2; \
		exit 1; \
	fi
endef

# $(1): 交给 tauri build 的 bundle 列表（空格分隔）
define run_tauri_build
	@echo ">> 构建安装包：$(1)"
	$(NPM) run tauri -- build --bundles $(1)
endef

help:
	@echo "ExcaliDrawio 构建命令"
	@echo ""
	@echo "当前系统: $(HOST_OS) ($(HOST_ARCH))"
	@echo "当前系统对应的安装包格式: $(if $(HOST_BUNDLES),$(HOST_BUNDLES),不支持)"
	@echo ""
	@echo "常用目标:"
	@echo "  make deps             初始化子模块并安装前端依赖（git submodule + npm ci）"
	@echo "  make dev              启动开发模式（Tauri + Vite）"
	@echo "  make test             运行前端单元测试与 Rust 单元测试"
	@echo "  make build-frontend   仅构建前端到 dist/"
	@echo "  make set-version X.Y.Z 修改应用版本（package.json / tauri.conf.json / Cargo）"
	@echo "  make installers       构建当前系统的全部安装包"
	@echo "                        Linux: deb rpm appimage；Windows: nsis msi；macOS: app dmg"
	@echo "  make artifacts        列出已经生成的安装包"
	@echo "  make clean            清理 dist/ 与 src-tauri/target/"
	@echo ""
	@echo "子模块操作:"
	@echo "  make submodule-init   初始化并检出子模块"
	@echo "  make submodule-update 同步子模块配置并检出记录的提交"
	@echo "  make submodule-pull   将 drawio 子模块更新到上游最新提交"
	@echo "  make submodule-status 查看子模块状态"
	@echo "  make sync-drawio      从子模块同步 draw.io 静态资源到 public/drawio/"
	@echo ""
	@echo "按系统构建（需在对应系统上执行）:"
	@echo "  make linux            Linux 安装包：deb、rpm、AppImage"
	@echo "  make windows          Windows 安装包：NSIS 安装程序、MSI"
	@echo "  make macos            macOS 安装包：.app、.dmg"
	@echo ""
	@echo "单一格式:"
	@echo "  make deb | rpm | appimage       （Linux）"
	@echo "  make nsis | msi                 （Windows）"
	@echo "  make app | dmg                  （macOS）"
	@echo ""
	@echo "说明: 安装包必须在对应系统上构建；在非目标系统上调用会直接报错，不会尝试交叉编译。"

info:
	@echo "host_os=$(HOST_OS)"
	@echo "host_arch=$(HOST_ARCH)"
	@echo "bundles=$(HOST_BUNDLES)"
	@echo "bundle_dir=$(BUNDLE_DIR)"

deps:
	git submodule update --init --recursive
	$(NPM) ci
	$(NODE) scripts/sync-drawio.mjs

dev:
	$(NPM) run tauri dev

test:
	$(NPM) test
	$(CARGO) test --manifest-path src-tauri/Cargo.toml

build-frontend:
	$(NPM) run build

# ---- 子模块 ---------------------------------------------------------------

submodule-init:
	git submodule update --init --recursive

submodule-update:
	git submodule sync --recursive
	git submodule update --init --recursive

submodule-pull:
	git submodule update --remote $(DRAWIO_SUBMODULE)
	$(NODE) scripts/sync-drawio.mjs
	@echo "已更新 $(DRAWIO_SUBMODULE) 到上游最新提交，请确认后提交新的子模块指针。"

submodule-status:
	git submodule status --recursive

sync-drawio:
	$(NODE) scripts/sync-drawio.mjs

ifeq ($(filter set-version,$(MAKECMDGOALS)),set-version)
ifndef VERSION
SET_VERSION_ARG := $(word 2,$(MAKECMDGOALS))
ifneq ($(SET_VERSION_ARG),)
$(eval $(SET_VERSION_ARG): ; @:)
endif
endif
endif

set-version:
	@if [ -z "$(VERSION)$(SET_VERSION_ARG)" ]; then echo "用法：make set-version X.Y.Z（例如 make set-version 0.1.0）" >&2; exit 1; fi
	@$(NODE) scripts/set-version.mjs "$(if $(VERSION),$(VERSION),$(SET_VERSION_ARG))"

# ---- 当前系统的全部安装包 -------------------------------------------------

installers:
	$(call check_node_deps)
ifeq ($(HOST_BUNDLES),)
	@echo "错误：暂不支持的系统 $(HOST_OS)，请使用 Windows、macOS 或 Linux。" >&2; exit 1
else
	$(call run_tauri_build,$(HOST_BUNDLES))
endif
	@$(MAKE) --no-print-directory artifacts

# ---- 按系统构建 -----------------------------------------------------------

linux:
	$(call check_node_deps)
	$(call check_host,linux,Linux,Linux)
	$(call run_tauri_build,deb rpm appimage)
	@$(MAKE) --no-print-directory artifacts

windows:
	$(call check_node_deps)
	$(call check_host,windows,Windows,Windows)
	$(call run_tauri_build,nsis msi)
	@$(MAKE) --no-print-directory artifacts

macos:
	$(call check_node_deps)
	$(call check_host,macos,macOS,macOS)
	$(call run_tauri_build,app dmg)
	@$(MAKE) --no-print-directory artifacts

# ---- 单一格式 -------------------------------------------------------------

linux-deb linux-rpm linux-appimage: linux-%:
	$(call check_node_deps)
	$(call check_host,linux,Linux,Linux)
	$(call run_tauri_build,$*)

windows-nsis windows-msi: windows-%:
	$(call check_node_deps)
	$(call check_host,windows,Windows,Windows)
	$(call run_tauri_build,$*)

macos-app macos-dmg: macos-%:
	$(call check_node_deps)
	$(call check_host,macos,macOS,macOS)
	$(call run_tauri_build,$*)

deb: linux-deb
rpm: linux-rpm
appimage: linux-appimage
nsis: windows-nsis
msi: windows-msi
app: macos-app
dmg: macos-dmg

artifacts:
	@echo "安装包输出目录：$(BUNDLE_DIR)"
	@found=0; \
	for pattern in 'deb/*.deb' 'rpm/*.rpm' 'appimage/*.AppImage' 'nsis/*.exe' 'msi/*.msi' 'dmg/*.dmg'; do \
		for file in $(BUNDLE_DIR)/$$pattern; do \
			if [ -f "$$file" ]; then echo "  $$file"; found=1; fi; \
		done; \
	done; \
	for appdir in $(BUNDLE_DIR)/macos/*.app; do \
		if [ -d "$$appdir" ]; then echo "  $$appdir"; found=1; fi; \
	done; \
	if [ "$$found" = "0" ]; then echo "  （还没有生成安装包）"; fi

clean:
	rm -rf dist src-tauri/target
