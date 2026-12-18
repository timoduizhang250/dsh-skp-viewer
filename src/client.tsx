/**
 * dsh-skp-viewer — read-only .skp preview for the DSH right sidebar.
 *
 * The file is parsed entirely in the browser process (no SketchUp, no bridge,
 * no upload). OpenSKP turns it into geometry; three.js draws the GLB; the
 * structure / material panels come from the parsed model itself.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SkpFile, toGLB } from 'openskp';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { analyzeSkpModel } from './analyze.js';
import { CSS } from './styles.js';

const ID = 'dsh-skp-viewer';
const NS = 'dshSkpViewer';
const HEW_KIND = 'skp-hew';
const HEW_TAB_ID = `${ID}:hew`;
const HEW_API = '/dsh-skp-viewer/hew';
let hostCtx = null;

function canOpenHewPanel() {
  return !!(hostCtx && hostCtx.sidebarRight && typeof hostCtx.sidebarRight.openTab === 'function');
}

function openHewPanel() {
  try {
    if (canOpenHewPanel()) hostCtx.sidebarRight.openTab(HEW_KIND);
  } catch (err) {
    console.warn('[skp-viewer] could not open Hew panel:', err);
  }
}

export const zh = {
  'viewer.title': 'SKP 模型查看器',
  'loading.title': '正在解析 SKP…',
  'loading.sub': 'OpenSKP 正在本地读取几何、组件与材质，文件不会上传或修改。',
  'error.title': '无法读取这个 SKP 文件',
  'error.hint': '可能原因：文件损坏、被加密，或使用了当前 OpenSKP 尚不支持的 SketchUp 格式。文件保持只读，未被修改。',
  'error.read': '读取文件失败，或文件超出了可读取的大小上限。文件保持只读，未被修改。',
  'error.retry': '重新尝试',
  'error.detail': '错误详情',
  'error.noBytes': '没有收到完整的文件字节，无法解析。',
  'readonly': '只读预览',
  'verdict.pass': '结构初检：未见提醒',
  'verdict.warn': '结构初检：{n} 项提醒',
  'stat.top': '顶层实例',
  'stat.instances': '放置实例',
  'stat.triangles': '三角面',
  'stat.definitions': '定义',
  'stat.materials': '材质',
  'stat.topSub': '组 {g} · 组件 {c}',
  'stat.depth': '最深 {n} 层',
  'stat.rawFaces': '原始面 {n}',
  'stat.defsSub': '组 {g} · 组件 {c}',
  'stat.materialsSub': '贴图 {t}',
  'meta.layers': '标签 {n}',
  'meta.scenes': '场景 {n}',
  'meta.parse': '解析 {ms} ms',
  'viewer.reset': '重置视角',
  'viewer.hidePanel': '收起面板',
  'viewer.showPanel': '展开面板',
  'viewer.aria': '3D 模型视图',
  'viewer.building': '正在构建 3D 视图…',
  'viewer.error': '3D 视图不可用：{msg}。结构与材质面板仍可使用。',
  'viewer.hint': '左键旋转 · 右键平移 · 滚轮缩放',
  'splitter.title': '拖动调整高度，双击复位',
  'tabs.aria': '检查器面板',
  'tabs.structure': '结构',
  'tabs.checks': '体检',
  'tabs.materials': '材质',
  'tree.hint': '悬停看图层 / 面数 / 放置次数',
  'tree.expand': '展开两级',
  'tree.collapse': '折叠全部',
  'tree.group': '组',
  'tree.component': '组件',
  'tree.missing': '缺失',
  'tree.count': '{n} 个节点',
  'tree.tooltip': '图层：{layer} · 面 {faces} · 边 {edges} · 放置 {placed} 次',
  'tree.truncated': '节点较多，仅列出前 {n} 个；3D 视图仍显示完整模型。',
  'tree.empty': '没有可显示的实例',
  'checks.passed': '{n} 项通过',
  'checks.warned': '{n} 项提醒',
  'checks.source': '按 sketchup-component-delivery 的结构条目做快速初检。',
  'checks.disclaimer': '仅覆盖组件结构、命名复用与贴图有无，不等同于完整交付验收；贴图覆盖范围、UV 比例、几何质量与建模习惯仍需复核。',
  'check.single-top-component.title': '单一顶层组件',
  'check.no-raw-groups.title': '不保留原始组',
  'check.no-empty-definitions.title': '无空定义',
  'check.no-unused-definitions.title': '无未使用定义',
  'check.meaningful-names.title': '名称可读',
  'check.loose-root-geometry.title': '根层无游离几何',
  'check.shared-components.title': '组件复用',
  'check.material-textures.title': '材质贴图',
  'singleTop.pass': '顶层为 1 个组件实例：{name}',
  'singleTop.warnGroup': '唯一的顶层实例「{name}」是“组”，不是组件',
  'singleTop.warnZero': '模型根层没有顶层实例',
  'singleTop.warnMany': '模型根层有 {n} 个并列顶层实例',
  'singleTop.hint': '建议：整个交付物收进 1 个顶层装配组件（多栋建筑等确需并列时再例外登记）。',
  'groups.pass': '没有 Group 定义，全部是组件',
  'groups.warn': '{n} 个定义是原始组：{names}',
  'groups.hint': '建议：把需要保留、替换或复用的部件改为组件定义；交付物中的原始组应为 0。',
  'empty.pass': '没有空定义',
  'empty.warn': '{n} 个空定义：{names}',
  'unused.pass': '没有未被引用的定义',
  'unused.warn': '{n} 个定义未被任何实例引用：{names}',
  'names.pass': '定义名称均可读，没有自动编号名',
  'names.warn': '{n} 个定义名称像自动生成：{names}',
  'loose.pass': '根层没有未归入实例的游离面或边',
  'loose.warn': '根层有 {faces} 个面、{edges} 条边未归入实例',
  'shared.pass': '{n} 个定义被重复放置：{names}',
  'shared.info': '没有检测到重复放置的定义（单件模型可忽略）',
  'textures.pass': '{n}/{total} 个材质带嵌入贴图',
  'textures.info': '材质均未嵌入贴图（共 {total} 个材质）',
  'textures.hint': '此处只统计是否嵌入位图；贴图是否覆盖指定表面、物理比例与 UV 是否正确不在此检查内。',
  'material.summary': '材质 {total} · 嵌入贴图 {textures}',
  'material.tex': '贴图 {w}×{h} mm · {size}',
  'material.flat': '纯色',
  'material.alpha': '半透明 α≈{a}',
  'material.empty': '没有材质',
  'material.noTexNote': '此模型未嵌入任何贴图。如含砖、木、石等大面积表面，请按交付规范核查真实贴图、物理比例与 UV。',
  'material.hasTexNote': '已检测到嵌入贴图；缩略图、UV 朝向与瓦片比例仍需人工复核。',
  'hew.open': 'Hew 中文',
  'hew.openTitle': '在右侧栏打开 Hew 集成：启动插件内置的 Hew、叠加中文翻译、检查并更新内置运行文件',
  'hew.title': 'Hew 中文',
  'hew.guide': '启动插件内置的 Hew、叠加中文翻译、检查并更新内置运行文件',
  'hew.badge': '内置官方版 · 中文浮层',
  'hew.subtitle': '插件自带 Hew 1.5.2 官方运行文件，中文层悬浮在界面之上；建模功能保持原样，无需在本机另装 Hew。',
  'hew.loading': '正在读取 Hew 状态…',
  'hew.unreachable': '无法连接 DSH 主机接口。请确认插件已启用，并刷新 DSH 页面。',
  'hew.retry': '重试',
  'hew.status.title': '运行状态',
  'hew.status.installed': '内置文件已就绪',
  'hew.status.notInstalled': '内置文件缺失',
  'hew.status.running': '运行中',
  'hew.status.stopped': '未运行',
  'hew.status.overlay': '中文叠加层',
  'hew.status.overlayOn': '已生效',
  'hew.status.overlayOff': '未生效',
  'hew.status.overlayDisabled': '已关闭',
  'hew.status.port': '叠加层端口 {port}',
  'hew.status.overlayMeta': '叠加层 v{v} · 静态词条 {s} · 动态模板 {d}',
  'hew.status.version': '版本 {v}',
  'hew.status.pid': 'PID {pids}',
  'hew.action.launch': '启动 Hew（中文）',
  'hew.action.launchPlain': '启动 Hew',
  'hew.action.attach': '连接并应用中文',
  'hew.action.reapply': '重新应用中文叠加层',
  'hew.action.close': '关闭 Hew',
  'hew.action.toggleOn': '开启中文叠加层',
  'hew.action.toggleOff': '关闭中文叠加层',
  'hew.toggle.title': '中文叠加层（悬浮翻译）',
  'hew.toggle.desc': '开启后，Hew 界面的菜单、工具提示和面板会显示中文；关闭即恢复英文。中文只作用于界面显示，不改动模型文件。',
  'hew.hint.runningNoDebug': '检测到内置 Hew 正在运行，但没有开启中文叠加层所需的调试端口。请先保存并退出这个 Hew，再点击“启动 Hew（中文）”。',
  'hew.hint.closeFirst': '若 Hew 中有未保存的修改，关闭时请先在 Hew 窗口里处理保存提示。',
  'hew.hint.closeUnsupported': '当前系统不支持从插件关闭 Hew，请手动退出后重试。',
  'hew.hint.platformUnsupported': '此插件包只内置了 Windows x64 版 Hew；当前系统无法启动或更新内置 Hew。',
  'hew.hint.bundledMissing': '插件包内的 Hew 运行文件缺失（vendor/hew/win-x64）。请重新安装或解压完整的插件包。',
  'hew.hint.otherHew': '检测到另一个 Hew（例如系统安装的 Hew）正在运行。本插件只启动和管理自带的 Hew，不会关闭或接管其他 Hew；请先保存并退出那个 Hew。',
  'hew.warning.overlayMismatch': '中文词库针对 {overlay}，内置 Hew 为 {hew}：新版本新增的界面文案可能暂时显示英文，等待插件更新词库。',
  'hew.update.title': '内置 Hew 官方更新',
  'hew.update.current': '当前版本 {v}',
  'hew.update.check': '检查更新',
  'hew.update.checking': '正在检查…',
  'hew.update.latest': '最新版本 {v}',
  'hew.update.upToDate': '已是最新版本。',
  'hew.update.available': '发现新版本 {v}，下载后由插件校验官方签名并替换内置运行文件。',
  'hew.update.download': '下载更新',
  'hew.update.downloading': '正在下载… {p}%',
  'hew.update.downloadingUnknown': '正在下载… {mb} MB',
  'hew.update.verifying': '正在校验官方签名…',
  'hew.update.downloaded': '已下载并通过签名校验：{name}（{size}）',
  'hew.update.install': '更新内置 Hew',
  'hew.update.installing': '正在校验并更新内置 Hew…',
  'hew.update.extracting': '正在解包官方更新…',
  'hew.update.closeHewFirst': '请先保存并关闭插件内置的 Hew，再安装更新。',
  'hew.update.notes': '更新说明（官方原文）',
  'hew.update.source': '更新来自 Hew 官方 GitHub Releases；插件校验官方 Minisign 签名后，只替换自带的 hew.exe 与 hew-cli.exe，不运行系统安装程序，也不改动系统安装的 Hew。',
  'hew.update.error': '检查更新失败：{msg}',
  'hew.update.noCurrent': '无法读取当前 Hew 版本。',
  'hew.error.action': '操作失败：{msg}',
  'hew.error.network': '请求 DSH 主机接口失败：{msg}',
};

export const en = {
  'viewer.title': 'SKP Model Viewer',
  'loading.title': 'Parsing SKP…',
  'loading.sub': 'OpenSKP is reading geometry, components and materials locally. The file is never uploaded or modified.',
  'error.title': 'Could not read this SKP file',
  'error.hint': 'The file may be damaged, encrypted, or use a SketchUp format OpenSKP does not support yet. It stays read-only and untouched.',
  'error.read': 'The file could not be read, or exceeds the readable size limit. It stays read-only and untouched.',
  'error.retry': 'Try again',
  'error.detail': 'Error details',
  'error.noBytes': 'The complete file bytes were not provided, so the model cannot be parsed.',
  'readonly': 'Read-only',
  'verdict.pass': 'Structure check: no warnings',
  'verdict.warn': 'Structure check: {n} warning(s)',
  'stat.top': 'Top level',
  'stat.instances': 'Instances',
  'stat.triangles': 'Triangles',
  'stat.definitions': 'Definitions',
  'stat.materials': 'Materials',
  'stat.topSub': '{g} Groups · {c} Comp.',
  'stat.depth': 'depth {n}',
  'stat.rawFaces': '{n} raw faces',
  'stat.defsSub': 'Groups {g} · Comp. {c}',
  'stat.materialsSub': 'Textures {t}',
  'meta.layers': 'Tags {n}',
  'meta.scenes': 'Scenes {n}',
  'meta.parse': 'parse {ms} ms',
  'viewer.reset': 'Reset view',
  'viewer.hidePanel': 'Hide panel',
  'viewer.showPanel': 'Show panel',
  'viewer.aria': '3D model view',
  'viewer.building': 'Building 3D view…',
  'viewer.error': '3D view unavailable: {msg}. Structure and material panels still work.',
  'viewer.hint': 'Drag to orbit · Right-drag to pan · Scroll to zoom',
  'splitter.title': 'Drag to resize, double-click to reset',
  'tabs.aria': 'Inspector panels',
  'tabs.structure': 'Structure',
  'tabs.checks': 'Checks',
  'tabs.materials': 'Materials',
  'tree.hint': 'Hover for tag / faces / placements',
  'tree.expand': 'Expand 2 levels',
  'tree.collapse': 'Collapse all',
  'tree.group': 'Group',
  'tree.component': 'Comp',
  'tree.missing': 'Missing',
  'tree.count': '{n} nodes',
  'tree.tooltip': 'Tag: {layer} · {faces} faces · {edges} edges · placed {placed}×',
  'tree.truncated': 'Large model: only the first {n} nodes are listed. The 3D view still shows everything.',
  'tree.empty': 'No instances to show',
  'checks.passed': '{n} passed',
  'checks.warned': '{n} warning(s)',
  'checks.source': 'Quick structural pre-check based on sketchup-component-delivery.',
  'checks.disclaimer': 'Covers component structure, naming/reuse and texture presence only. It is not a full delivery acceptance; texture coverage, UV scale, geometry quality and modeling habits still need review.',
  'check.single-top-component.title': 'Single top-level component',
  'check.no-raw-groups.title': 'No raw Groups',
  'check.no-empty-definitions.title': 'No empty definitions',
  'check.no-unused-definitions.title': 'No unused definitions',
  'check.meaningful-names.title': 'Meaningful names',
  'check.loose-root-geometry.title': 'No loose root geometry',
  'check.shared-components.title': 'Component reuse',
  'check.material-textures.title': 'Material textures',
  'singleTop.pass': 'One top-level component instance: {name}',
  'singleTop.warnGroup': 'The only top-level instance “{name}” is a Group, not a Component',
  'singleTop.warnZero': 'The model root has no top-level instance',
  'singleTop.warnMany': 'The root has {n} sibling top-level instances',
  'singleTop.hint': 'Guideline: wrap the deliverable in one top-level assembly Component (register exceptions for deliberate multi-building sets).',
  'groups.pass': 'No Group definitions — everything is a Component',
  'groups.warn': '{n} definition(s) are raw Groups: {names}',
  'groups.hint': 'Guideline: turn parts that must be kept, swapped or reused into Component definitions; a deliverable should have 0 raw Groups.',
  'empty.pass': 'No empty definitions',
  'empty.warn': '{n} empty definition(s): {names}',
  'unused.pass': 'No unreferenced definitions',
  'unused.warn': '{n} definition(s) are not referenced by any instance: {names}',
  'names.pass': 'All definition names are readable — no auto-numbered names',
  'names.warn': '{n} definition name(s) look auto-generated: {names}',
  'loose.pass': 'No loose faces or edges at the root',
  'loose.warn': 'The root holds {faces} loose faces and {edges} loose edges',
  'shared.pass': '{n} definition(s) are placed more than once: {names}',
  'shared.info': 'No repeated placements found (fine for a single-piece model)',
  'textures.pass': '{n}/{total} material(s) carry an embedded texture',
  'textures.info': 'No embedded textures in any material ({total} total)',
  'textures.hint': 'This only counts embedded bitmaps; whether the required surfaces use them, at the right physical scale and UV, is not checked here.',
  'material.summary': 'Materials {total} · embedded textures {textures}',
  'material.tex': 'Texture {w}×{h} mm · {size}',
  'material.flat': 'Flat color',
  'material.alpha': 'Translucent α≈{a}',
  'material.empty': 'No materials',
  'material.noTexNote': 'No textures are embedded. If the model contains brick, wood, stone or other large surfaces, check real textures, physical scale and UV against the delivery spec.',
  'material.hasTexNote': 'Embedded textures detected; thumbnails, UV orientation and tiling still need human review.',
  'hew.open': 'Hew 中文',
  'hew.openTitle': 'Open Hew integration: launch the bundled Hew, overlay Chinese, check and install bundled updates',
  'hew.title': 'Hew 中文',
  'hew.guide': 'Launch the bundled Hew, overlay Chinese UI, and check for bundled updates',
  'hew.badge': 'Bundled official build · Chinese overlay',
  'hew.subtitle': 'Ships Hew 1.5.2 official runtime files with a floating Chinese layer. Modeling features stay unchanged; no separate Hew installation is required.',
  'hew.loading': 'Reading Hew status…',
  'hew.unreachable': 'Could not reach the DSH host API. Check that the plugin is enabled and refresh DSH.',
  'hew.retry': 'Retry',
  'hew.status.title': 'Status',
  'hew.status.installed': 'Bundled files ready',
  'hew.status.notInstalled': 'Bundled files missing',
  'hew.status.running': 'Running',
  'hew.status.stopped': 'Not running',
  'hew.status.overlay': 'Chinese overlay',
  'hew.status.overlayOn': 'Active',
  'hew.status.overlayOff': 'Not active',
  'hew.status.overlayDisabled': 'Turned off',
  'hew.status.port': 'Overlay port {port}',
  'hew.status.overlayMeta': 'Overlay v{v} · {s} static entries · {d} dynamic templates',
  'hew.status.version': 'Version {v}',
  'hew.status.pid': 'PID {pids}',
  'hew.action.launch': 'Launch Hew (Chinese)',
  'hew.action.launchPlain': 'Launch Hew',
  'hew.action.attach': 'Attach and apply Chinese',
  'hew.action.reapply': 'Re-apply Chinese overlay',
  'hew.action.close': 'Close Hew',
  'hew.action.toggleOn': 'Turn on Chinese overlay',
  'hew.action.toggleOff': 'Turn off Chinese overlay',
  'hew.toggle.title': 'Chinese overlay (floating translation)',
  'hew.toggle.desc': 'When on, Hew’s menus, tooltips and panels display in Chinese; turn it off to restore English. Only the UI is translated; model files are untouched.',
  'hew.hint.runningNoDebug': 'The bundled Hew is running without the debugging port required for the Chinese overlay. Save your work, quit this Hew, then click “Launch Hew (Chinese)”.',
  'hew.hint.closeFirst': 'If Hew has unsaved changes, handle its save prompt before closing.',
  'hew.hint.closeUnsupported': 'This system cannot close Hew from the plugin. Quit Hew manually and try again.',
  'hew.hint.platformUnsupported': 'This plugin bundle includes Hew for Windows x64 only; the bundled Hew cannot be launched or updated on this system.',
  'hew.hint.bundledMissing': 'The bundled Hew runtime files are missing (vendor/hew/win-x64). Reinstall or extract the complete plugin package.',
  'hew.hint.otherHew': 'Another Hew (for example, a system-installed Hew) is running. This plugin only starts and manages its own bundled Hew; it will not close or take over the other Hew. Save and quit that Hew first.',
  'hew.warning.overlayMismatch': 'The Chinese dictionary targets {overlay}, while the bundled Hew is {hew}. New UI strings may remain in English until the plugin dictionary is updated.',
  'hew.update.title': 'Bundled Hew official updates',
  'hew.update.current': 'Current version {v}',
  'hew.update.check': 'Check for updates',
  'hew.update.checking': 'Checking…',
  'hew.update.latest': 'Latest version {v}',
  'hew.update.upToDate': 'You are up to date.',
  'hew.update.available': 'Version {v} is available. Download it, verify the official signature, and replace the bundled runtime files here.',
  'hew.update.download': 'Download update',
  'hew.update.downloading': 'Downloading… {p}%',
  'hew.update.downloadingUnknown': 'Downloading… {mb} MB',
  'hew.update.verifying': 'Verifying the official signature…',
  'hew.update.downloaded': 'Downloaded and signature verified: {name} ({size})',
  'hew.update.install': 'Update bundled Hew',
  'hew.update.installing': 'Verifying and updating bundled Hew…',
  'hew.update.extracting': 'Extracting the official update…',
  'hew.update.closeHewFirst': 'Save and close the bundled Hew before installing the update.',
  'hew.update.notes': 'Release notes (official text)',
  'hew.update.source': 'Updates come from Hew’s official GitHub Releases. After verifying the official Minisign signature, the plugin replaces only its bundled hew.exe and hew-cli.exe; it does not run the system installer or touch a system-installed Hew.',
  'hew.update.error': 'Update check failed: {msg}',
  'hew.update.noCurrent': 'Could not read the installed Hew version.',
  'hew.error.action': 'Action failed: {msg}',
  'hew.error.network': 'Request to DSH host API failed: {msg}',
};

export function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => (params[key] === undefined || params[key] === null ? match : String(params[key])));
}

function useTranslator(rawT) {
  return useCallback((key, params) => {
    let text;
    if (typeof rawT === 'function') {
      try { text = rawT(key, params); } catch { text = undefined; }
    }
    if (typeof text !== 'string' || text === '' || text === key) text = zh[key] ?? key;
    return interpolate(text, params);
  }, [rawT]);
}

function formatBytes(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const value = Number(n);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

function formatNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function cleanVersion(v) {
  return String(v ?? '').replace(/[{}]/g, '').trim() || '?';
}

function shortUnits(u) {
  const raw = String(u ?? '').trim();
  const map = {
    Meters: 'm', Meter: 'm', Millimeters: 'mm', Millimeter: 'mm', Centimeters: 'cm', Centimeter: 'cm',
    Inches: 'in', Inch: 'in', Feet: 'ft', Foot: 'ft',
  };
  return map[raw] || raw || '?';
}

function fileNameFromAddress(address) {
  const raw = String(address ?? '').split(/[\\/]/).pop() || 'model.skp';
  try { return decodeURIComponent(raw); } catch { return raw; }
}

function collectExpanded(tree, maxDepth = 1) {
  const keys = new Set();
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.children.length > 0 && node.depth <= maxDepth) {
        keys.add(node.key);
        walk(node.children);
      }
    }
  };
  walk(tree || []);
  return keys;
}

function describeCheck(c, t) {
  switch (c.id) {
    case 'single-top-component':
      if (c.status === 'pass') return { detail: t('singleTop.pass', { name: c.name }), hint: '' };
      if (c.value === 0) return { detail: t('singleTop.warnZero'), hint: t('singleTop.hint') };
      if (c.value === 1) return { detail: t('singleTop.warnGroup', { name: c.name || '?' }), hint: t('singleTop.hint') };
      return { detail: t('singleTop.warnMany', { n: c.value }), hint: t('singleTop.hint') };
    case 'no-raw-groups':
      return c.status === 'pass'
        ? { detail: t('groups.pass'), hint: '' }
        : { detail: t('groups.warn', { n: c.value, names: c.names }), hint: t('groups.hint') };
    case 'no-empty-definitions':
      return c.status === 'pass' ? { detail: t('empty.pass'), hint: '' } : { detail: t('empty.warn', { n: c.value, names: c.names }), hint: '' };
    case 'no-unused-definitions':
      return c.status === 'pass' ? { detail: t('unused.pass'), hint: '' } : { detail: t('unused.warn', { n: c.value, names: c.names }), hint: '' };
    case 'meaningful-names':
      return c.status === 'pass' ? { detail: t('names.pass'), hint: '' } : { detail: t('names.warn', { n: c.value, names: c.names }), hint: '' };
    case 'loose-root-geometry':
      return c.status === 'pass' ? { detail: t('loose.pass'), hint: '' } : { detail: t('loose.warn', { faces: c.faces, edges: c.edges }), hint: '' };
    case 'shared-components':
      return c.status === 'pass'
        ? { detail: t('shared.pass', { n: c.value, names: c.names }), hint: '' }
        : { detail: t('shared.info'), hint: '' };
    case 'material-textures':
      return c.status === 'pass'
        ? { detail: t('textures.pass', { n: c.value, total: c.total }), hint: t('textures.hint') }
        : { detail: t('textures.info', { total: c.total }), hint: t('textures.hint') };
    default:
      return { detail: '', hint: '' };
  }
}

function IconCube() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.8 21 7.4v9.2L12 21.2 3 16.6V7.4L12 2.8Z" />
      <path d="m3.3 7.5 8.7 4.7 8.7-4.7" />
      <path d="M12 12.2v8.8" />
    </svg>
  );
}

function IconReset() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function IconPanel() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 14h18" />
    </svg>
  );
}

function IconChevron() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      if (!material) continue;
      for (const key of Object.keys(material)) {
        const value = material[key];
        if (value && value.isTexture && typeof value.dispose === 'function') value.dispose();
      }
      if (typeof material.dispose === 'function') material.dispose();
    }
  });
}

function Viewer3D({ glb, t, inspectorOpen, onToggleInspector, refitSignal }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const fitRef = useRef(() => {});
  const [glError, setGlError] = useState('');
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || !glb) return undefined;

    let disposed = false;
    let raf = 0;
    let renderer = null;
    let scene = null;
    let camera = null;
    let controls = null;
    let grid = null;
    let modelRoot = null;
    let pmrem = null;
    let envRT = null;
    let resizeObs = null;
    setGlError('');
    setSceneReady(false);

    const fail = (err) => {
      if (disposed) return;
      setGlError((err && err.message) ? err.message : String(err || 'unknown error'));
      setSceneReady(false);
    };

    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (err) {
      fail(err);
      return undefined;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000);

    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envRT = pmrem.fromScene(room, 0.04);
      if (typeof room.dispose === 'function') room.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.55;
    } catch {
      if (envRT) { envRT.dispose(); envRT = null; }
      if (pmrem) { pmrem.dispose(); pmrem = null; }
    }

    scene.add(new THREE.HemisphereLight(0xffffff, 0x6c7480, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(4, 8, 6);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.65);
    fillLight.position.set(-6, 3, -4);
    scene.add(fillLight);

    const resize = () => {
      if (disposed || !renderer || !camera) return;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resizeObs = new ResizeObserver(resize);
    resizeObs.observe(container);
    resize();

    const center = new THREE.Vector3(0, 0, 0);
    let radius = 1;
    const loader = new GLTFLoader();
    loader.parse(glb, '', (gltf) => {
      if (disposed) { disposeObject(gltf.scene); return; }
      try {
        modelRoot = gltf.scene;
        scene.add(modelRoot);
        const box = new THREE.Box3().setFromObject(modelRoot);
        if (box.isEmpty()) {
          center.set(0, 0, 0);
          radius = 1;
        } else {
          box.getCenter(center);
          const size = box.getSize(new THREE.Vector3());
          radius = Math.max(size.length() * 0.5, 0.001);
          const gridSize = Math.max(size.x, size.z, radius * 1.5) * 2.3;
          grid = new THREE.GridHelper(gridSize, 24, 0x93a1b5, 0x6d7788);
          const gridMaterial = Array.isArray(grid.material) ? grid.material[0] : grid.material;
          if (gridMaterial) {
            gridMaterial.transparent = true;
            gridMaterial.opacity = 0.2;
            gridMaterial.depthWrite = false;
          }
          grid.position.set(center.x, box.min.y - Math.max(radius * 0.003, 0.0005), center.z);
          scene.add(grid);
        }

        controls = new OrbitControls(camera, canvas);
        controls.enableDamping = true;
        controls.dampingFactor = 0.09;
        controls.screenSpacePanning = true;
        controls.minDistance = radius * 0.12;
        controls.maxDistance = radius * 14;
        controls.maxPolarAngle = Math.PI * 0.94;

        const fit = () => {
          if (disposed || !camera || !controls) return;
          resize();
          const aspect = Math.max(0.05, camera.aspect);
          const vFov = THREE.MathUtils.degToRad(camera.fov);
          const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
          const fitFov = Math.min(vFov, hFov);
          const dist = (radius / Math.sin(fitFov / 2)) * 1.1;
          const dir = new THREE.Vector3(0.95, 0.7, 1.25).normalize();
          camera.position.copy(center).addScaledVector(dir, dist);
          camera.near = Math.max(radius * 0.005, 0.0001);
          camera.far = Math.max(radius * 200, 100);
          camera.updateProjectionMatrix();
          controls.target.copy(center);
          controls.minDistance = radius * 0.12;
          controls.maxDistance = radius * 14;
          controls.update();
        };
        fitRef.current = fit;
        fit();
        setSceneReady(true);

        const tick = () => {
          if (disposed) return;
          raf = requestAnimationFrame(tick);
          if (controls) controls.update();
          renderer.render(scene, camera);
        };
        tick();
      } catch (err) {
        fail(err);
      }
    }, (err) => fail(err));

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      fitRef.current = () => {};
      if (resizeObs) resizeObs.disconnect();
      if (controls) { controls.dispose(); controls = null; }
      if (grid) {
        scene.remove(grid);
        if (grid.geometry) grid.geometry.dispose();
        const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
        for (const m of mats) if (m && typeof m.dispose === 'function') m.dispose();
        grid = null;
      }
      if (modelRoot) { scene.remove(modelRoot); disposeObject(modelRoot); modelRoot = null; }
      if (scene) scene.environment = null;
      if (envRT) { envRT.dispose(); envRT = null; }
      if (pmrem) { pmrem.dispose(); pmrem = null; }
      if (renderer) { renderer.dispose(); if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss(); renderer = null; }
    };
  }, [glb]);

  useEffect(() => {
    if (refitSignal > 0) fitRef.current();
  }, [refitSignal]);

  return (
    <div className="skp-viewer3d" ref={containerRef}>
      <canvas ref={canvasRef} className="skp-canvas" role="img" aria-label={t('viewer.aria')} />
      {!sceneReady && !glError && (
        <div className="skp-viewer-overlay">
          <div className="skp-spinner" aria-hidden="true" />
          <span>{t('viewer.building')}</span>
        </div>
      )}
      {glError && (
        <div className="skp-viewer-overlay error">
          <strong>{t('viewer.aria')}</strong>
          <span>{t('viewer.error', { msg: glError })}</span>
        </div>
      )}
      <div className="skp-view-tools">
        <button type="button" className="skp-tool" disabled={!sceneReady || Boolean(glError)} onClick={() => fitRef.current()} title={t('viewer.reset')}>
          <IconReset />
          <span>{t('viewer.reset')}</span>
        </button>
        <button type="button" className="skp-tool" onClick={onToggleInspector} title={inspectorOpen ? t('viewer.hidePanel') : t('viewer.showPanel')}>
          <IconPanel />
          <span>{inspectorOpen ? t('viewer.hidePanel') : t('viewer.showPanel')}</span>
        </button>
      </div>
      {sceneReady && !glError && <div className="skp-hint">{t('viewer.hint')}</div>}
    </div>
  );
}

function TreeNode({ node, t, expanded, onToggle }) {
  const hasChildren = node.children.length > 0;
  const open = hasChildren && expanded.has(node.key);
  const layer = node.layer || 'Layer0';
  const tooltip = t('tree.tooltip', { layer, faces: node.faces, edges: node.edges, placed: node.placed });
  const typeLabel = node.missing ? t('tree.missing') : (node.isGroup ? t('tree.group') : t('tree.component'));
  const typeClass = node.missing ? 'missing' : (node.isGroup ? 'group' : 'component');
  return (
    <div>
      <div className="skp-tree-row" style={{ paddingLeft: 3 + node.depth * 13 }} title={tooltip}>
        <button
          type="button"
          className={`skp-twisty${hasChildren ? '' : ' leaf'}${open ? ' open' : ''}`}
          tabIndex={hasChildren ? 0 : -1}
          aria-label={open ? 'collapse' : 'expand'}
          aria-expanded={hasChildren ? open : undefined}
          onClick={() => { if (hasChildren) onToggle(node.key); }}
        >
          {hasChildren ? <IconChevron /> : <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'currentColor', display: 'block' }} />}
        </button>
        <span className={`skp-type ${typeClass}`}>{typeLabel}</span>
        <span className={`skp-node-name${node.missing ? ' missing' : ''}`}>{node.name}</span>
        {node.placed > 1 && <span className="skp-node-count" title={tooltip}>×{node.placed}</span>}
      </div>
      {open && node.children.map((child) => (
        <TreeNode key={child.key} node={child} t={t} expanded={expanded} onToggle={onToggle} />
      ))}
    </div>
  );
}

function TreePanel({ report, t, expanded, setExpanded }) {
  const onToggle = useCallback((key) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, [setExpanded]);
  return (
    <div>
      <div className="skp-tree-toolbar">
        <span className="skp-tree-hint" title={t('tree.hint')}>{t('tree.count', { n: report.treeNodeCount })} · {t('tree.hint')}</span>
        <div className="skp-tree-actions">
          <button type="button" className="skp-mini-btn" onClick={() => setExpanded(collectExpanded(report.tree, 1))}>{t('tree.expand')}</button>
          <button type="button" className="skp-mini-btn" onClick={() => setExpanded(new Set())}>{t('tree.collapse')}</button>
        </div>
      </div>
      {report.tree.length === 0
        ? <div className="skp-empty">{t('tree.empty')}</div>
        : (
          <div className="skp-tree" role="tree">
            {report.tree.map((node) => (
              <TreeNode key={node.key} node={node} t={t} expanded={expanded} onToggle={onToggle} />
            ))}
          </div>
        )}
      {report.treeTruncated && <div className="skp-tree-truncated">{t('tree.truncated', { n: report.treeNodeCount })}</div>}
    </div>
  );
}

function ChecksPanel({ report, t }) {
  return (
    <div>
      <div className="skp-check-summary">
        <span className="skp-pill pass">✓ {t('checks.passed', { n: report.passCount })}</span>
        <span className="skp-pill warn">! {t('checks.warned', { n: report.warnCount })}</span>
      </div>
      <div className="skp-check-list">
        {report.checks.map((c) => {
          const { detail, hint } = describeCheck(c, t);
          const icon = c.status === 'pass' ? '✓' : (c.status === 'warn' ? '!' : 'i');
          return (
            <div key={c.id} className={`skp-check ${c.status}`}>
              <div className="skp-check-icon" aria-hidden="true">{icon}</div>
              <div className="skp-check-body">
                <div className="skp-check-title">{t(`check.${c.id}.title`)}</div>
                <div className="skp-check-detail">{detail}</div>
                {hint && <div className="skp-check-hint">{hint}</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="skp-disclaimer">
        <div>{t('checks.source')}</div>
        <div style={{ marginTop: 4 }}>{t('checks.disclaimer')}</div>
      </div>
    </div>
  );
}

function MaterialsPanel({ report, t }) {
  const { materials, counts } = report;
  return (
    <div>
      <div className="skp-mat-summary">{t('material.summary', { total: counts.materials, textures: counts.texturedMaterials })}</div>
      {materials.length === 0
        ? <div className="skp-empty">{t('material.empty')}</div>
        : (
          <div className="skp-mat-list">
            {materials.map((m, index) => {
              const hex = `#${m.color.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
              const tex = m.texture;
              const sub = tex
                ? `${t('material.tex', { w: tex.widthMm ?? '—', h: tex.heightMm ?? '—', size: formatBytes(tex.bytes) })} · ${hex}`
                : `${t('material.flat')} · ${hex} · rgb(${m.color.join(', ')})`;
              return (
                <div key={`${m.name}-${index}`} className="skp-mat-row">
                  <span className={`skp-swatch${m.hasTexture ? ' has-tex' : ''}`} style={{ background: hex }} title={hex} />
                  <div className="skp-mat-main">
                    <div className="skp-mat-name" title={m.name}>{m.name}</div>
                    <div className="skp-mat-sub" title={sub}>{sub}</div>
                  </div>
                  <div className="skp-mat-tags">
                    <span className={`skp-tag ${m.hasTexture ? 'tex' : 'flat'}`}>{m.hasTexture ? 'TEX' : t('material.flat')}</span>
                    {m.transparency < 0.999 && (
                      <span className="skp-tag alpha" title={`alpha ${m.transparency}`}>{t('material.alpha', { a: m.transparency.toFixed(2) })}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      <div className="skp-note">{counts.texturedMaterials > 0 ? t('material.hasTexNote') : t('material.noTexNote')}</div>
    </div>
  );
}

function SkpModelView({ report, glb, fileName, t }) {
  const [tab, setTab] = useState(report.warnCount > 0 ? 'checks' : 'structure');
  const [expanded, setExpanded] = useState(() => collectExpanded(report.tree));
  const [viewerPct, setViewerPct] = useState(46);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [refitSignal, setRefitSignal] = useState(0);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    setTab(report.warnCount > 0 ? 'checks' : 'structure');
    setExpanded(collectExpanded(report.tree));
    setViewerPct(46);
    setInspectorOpen(true);
    setRefitSignal(0);
  }, [report]);

  useEffect(() => {
    const timer = setTimeout(() => setRefitSignal((s) => s + 1), 90);
    return () => clearTimeout(timer);
  }, [inspectorOpen]);

  const toggleInspector = useCallback(() => setInspectorOpen((v) => !v), []);

  const onSplitterDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    event.preventDefault();
    dragRef.current = { startY: event.clientY, startPct: viewerPct, height: stage.getBoundingClientRect().height };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    setDragging(true);
  };
  const onSplitterMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = event.clientY - drag.startY;
    const pct = drag.startPct + (delta / Math.max(1, drag.height)) * 100;
    setViewerPct(Math.max(22, Math.min(78, pct)));
  };
  const endSplitterDrag = (event) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    setRefitSignal((s) => s + 1);
  };
  const resetSplit = () => {
    setViewerPct(46);
    setTimeout(() => setRefitSignal((s) => s + 1), 70);
  };

  const topGroups = report.tree.filter((n) => n.isGroup).length;
  const topComponents = report.tree.length - topGroups;
  const parseMs = Math.round((report.timings.parseMs || 0) + (report.timings.buildMs || 0) + (report.timings.glbMs || 0));
  const { counts } = report;

  const tabs = [
    { id: 'structure', label: t('tabs.structure'), count: formatNum(counts.placedInstances), cls: '' },
    { id: 'checks', label: t('tabs.checks'), count: report.warnCount > 0 ? formatNum(report.warnCount) : '✓', cls: report.warnCount > 0 ? 'warn' : 'good' },
    { id: 'materials', label: t('tabs.materials'), count: formatNum(counts.materials), cls: '' },
  ];

  return (
    <>
      <header className="skp-head">
        <div className="skp-title-row">
          <span className="skp-logo"><IconCube /></span>
          <span className="skp-filename" title={fileName}>{fileName}</span>
          <span className="skp-badge-ro">{t('readonly')}</span>
          {canOpenHewPanel() && (
            <button type="button" className="skp-hew-open" onClick={openHewPanel} title={t('hew.openTitle')}>
              <span className="skp-hew-open-dot" aria-hidden="true" />
              {t('hew.open')}
            </button>
          )}
        </div>
        <div className="skp-subrow">
          <button
            type="button"
            className={`skp-verdict ${report.warnCount > 0 ? 'warn' : 'pass'}`}
            onClick={() => { setTab('checks'); setInspectorOpen(true); }}
            title={t('tabs.checks')}
          >
            <span className="skp-verdict-dot" aria-hidden="true" />
            <span>{report.warnCount > 0 ? t('verdict.warn', { n: report.warnCount }) : t('verdict.pass')}</span>
          </button>
          <div className="skp-meta">
            <span>SU {cleanVersion(report.file.version)}</span>
            <span className="skp-meta-sep">·</span>
            <span>{shortUnits(report.file.units)}</span>
            <span className="skp-meta-sep">·</span>
            <span>{formatBytes(report.file.bytes)}</span>
            <span className="skp-meta-sep">·</span>
            <span>{t('meta.layers', { n: counts.layers })}</span>
            <span className="skp-meta-sep">·</span>
            <span>{t('meta.scenes', { n: counts.scenes })}</span>
            <span className="skp-meta-sep">·</span>
            <span>{t('meta.parse', { ms: parseMs })}</span>
          </div>
        </div>
        <div className="skp-stats">
          <div className="skp-stat">
            <div className="skp-stat-label">{t('stat.top')}</div>
            <div className="skp-stat-value">{formatNum(report.tree.length)}</div>
            <div className="skp-stat-sub">{t('stat.topSub', { g: topGroups, c: topComponents })}</div>
          </div>
          <div className="skp-stat">
            <div className="skp-stat-label">{t('stat.instances')}</div>
            <div className="skp-stat-value">{formatNum(counts.placedInstances)}</div>
            <div className="skp-stat-sub">{t('stat.depth', { n: counts.maxDepth })}</div>
          </div>
          <div className="skp-stat">
            <div className="skp-stat-label">{t('stat.triangles')}</div>
            <div className="skp-stat-value">{formatNum(counts.triangles)}</div>
            <div className="skp-stat-sub">{t('stat.rawFaces', { n: counts.rawFaces })}</div>
          </div>
          <div className="skp-stat">
            <div className="skp-stat-label">{t('stat.definitions')}</div>
            <div className="skp-stat-value">{formatNum(counts.definitions)}</div>
            <div className="skp-stat-sub">{t('stat.defsSub', { g: counts.groups, c: counts.components })}</div>
          </div>
          <div className="skp-stat">
            <div className="skp-stat-label">{t('stat.materials')}</div>
            <div className="skp-stat-value">{formatNum(counts.materials)}</div>
            <div className="skp-stat-sub">{t('stat.materialsSub', { t: counts.texturedMaterials })}</div>
          </div>
        </div>
      </header>

      <div className="skp-stage" ref={stageRef}>
        <div
          className={`skp-viewer${inspectorOpen ? '' : ' is-expanded'}`}
          style={inspectorOpen ? { flex: `0 0 ${viewerPct}%` } : undefined}
        >
          <Viewer3D
            glb={glb}
            t={t}
            inspectorOpen={inspectorOpen}
            onToggleInspector={toggleInspector}
            refitSignal={refitSignal}
          />
        </div>
        {inspectorOpen && (
          <>
            <div
              className={`skp-splitter${dragging ? ' dragging' : ''}`}
              role="separator"
              aria-orientation="horizontal"
              title={t('splitter.title')}
              onPointerDown={onSplitterDown}
              onPointerMove={onSplitterMove}
              onPointerUp={endSplitterDrag}
              onPointerCancel={endSplitterDrag}
              onDoubleClick={resetSplit}
            />
            <div className="skp-inspector">
              <div className="skp-tabs" role="tablist" aria-label={t('tabs.aria')}>
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    className="skp-tab"
                    onClick={() => setTab(item.id)}
                  >
                    <span>{item.label}</span>
                    <span className={`skp-tab-count ${item.cls}`}>{item.count}</span>
                  </button>
                ))}
              </div>
              <div className="skp-panel" key={tab} role="tabpanel">
                {tab === 'structure' && <TreePanel report={report} t={t} expanded={expanded} setExpanded={setExpanded} />}
                {tab === 'checks' && <ChecksPanel report={report} t={t} />}
                {tab === 'materials' && <MaterialsPanel report={report} t={t} />}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

export function HewPanel({ t }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${HEW_API}/status`, {
        method: 'GET',
        headers: { 'x-dsh-skp-viewer': '1' },
        cache: 'no-store',
      });
      let data = null;
      try { data = await res.json(); } catch { /* non-JSON */ }
      if (!res.ok || !data || data.ok === false) throw new Error((data && data.message) || `HTTP ${res.status}`);
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(String((err && err.message) || err));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let inFlight = false;
    const tick = async () => {
      if (!alive || inFlight) return;
      inFlight = true;
      try { await loadStatus(); } finally { inFlight = false; }
    };
    tick();
    const timer = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(timer); };
  }, [loadStatus]);

  const act = async (action, payload = {}) => {
    if (busy) return;
    setBusy(action);
    setMessage(null);
    try {
      const res = await fetch(`${HEW_API}/action`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-skp-viewer': '1' },
        body: JSON.stringify({ action, ...payload }),
      });
      let data = null;
      try { data = await res.json(); } catch { /* non-JSON */ }
      if (!data) throw new Error(`HTTP ${res.status}`);
      if (data.message) {
        setMessage({ kind: data.ok ? 'ok' : 'err', text: data.message });
      } else if (data.ok === false) {
        const detail = (data.update && data.update.error) || data.code || 'error';
        setMessage({ kind: 'err', text: data.update ? t('hew.update.error', { msg: detail }) : t('hew.error.action', { msg: detail }) });
      }
      await loadStatus();
    } catch (err) {
      setMessage({ kind: 'err', text: t('hew.error.network', { msg: String((err && err.message) || err) }) });
    } finally {
      setBusy('');
    }
  };

  if (!status) {
    return (
      <div className="skp-root hew-panel">
        <style>{CSS}</style>
        <div className="hew-state">
          {error ? (
            <>
              <div className="hew-state-title">{t('hew.unreachable')}</div>
              <div className="hew-state-detail">{error}</div>
              <button type="button" className="hew-btn primary" onClick={() => loadStatus()}>{t('hew.retry')}</button>
            </>
          ) : (
            <>
              <span className="hew-spinner" aria-hidden="true" />
              <div className="hew-state-title">{t('hew.loading')}</div>
            </>
          )}
        </div>
      </div>
    );
  }

  const hew = status.hew || {};
  const cdp = status.cdp || {};
  const overlay = status.overlay || {};
  const meta = overlay.meta;
  const update = status.update;
  const progress = status.progress;
  const platformSupported = status.platformSupported !== false;
  const running = !!hew.running;
  const otherRunning = !!hew.otherRunning;
  const attached = !!cdp.available;
  const overlayActive = !!overlay.active;
  const desired = overlay.desired !== false;
  const overlayMismatch = !!(meta && hew.version && overlay.matchesHew === false);
  const downloading = !!(progress && progress.phase === 'downloading');
  const verifyingDownload = busy === 'download-update' && progress && progress.phase === 'verifying';
  const installPhase = progress && ['verifying', 'extracting', 'installing'].includes(progress.phase) ? progress.phase : null;
  const downloadPct = downloading && progress.total > 0
    ? Math.max(0, Math.min(100, Math.round((progress.received / progress.total) * 100)))
    : null;
  const downloadMb = downloading ? Math.max(0, progress.received / (1024 * 1024)).toFixed(1) : null;
  const downloaded = update && update.downloaded;
  const pids = (hew.processes || []).map((p) => p.pid).join(', ');

  return (
    <div className="skp-root hew-panel">
      <style>{CSS}</style>
      <header className="hew-head">
        <div className="hew-head-row">
          <span className="skp-logo"><IconCube /></span>
          <div className="hew-head-text">
            <div className="hew-title">{t('hew.title')}</div>
            <div className="hew-subtitle">{t('hew.subtitle')}</div>
          </div>
          <span className="hew-badge">{t('hew.badge')}</span>
        </div>
      </header>
      <div className="hew-body">
        {error && (
          <div className="hew-banner err">
            <span>{t('hew.unreachable')}</span>
            <button type="button" className="hew-btn small" onClick={() => loadStatus()}>{t('hew.retry')}</button>
          </div>
        )}
        {!platformSupported && <div className="hew-banner warn">{t('hew.hint.platformUnsupported')}</div>}
        {platformSupported && !hew.installed && <div className="hew-banner warn">{t('hew.hint.bundledMissing')}</div>}
        {otherRunning && <div className="hew-banner warn">{t('hew.hint.otherHew')}</div>}

        <section className="hew-card">
          <div className="hew-card-head">
            <h3>{t('hew.status.title')}</h3>
            <span className={`hew-pill ${running ? 'on' : 'off'}`}>
              <span className="hew-dot" aria-hidden="true" />
              {running ? t('hew.status.running') : t('hew.status.stopped')}
            </span>
          </div>
          <div className="hew-rows">
            <div className="hew-row">
              <span>Hew</span>
              <b>{hew.installed ? (hew.version ? t('hew.status.version', { v: hew.version }) : t('hew.status.installed')) : t('hew.status.notInstalled')}</b>
            </div>
            {running && pids && (
              <div className="hew-row">
                <span>PID</span>
                <b>{t('hew.status.pid', { pids })}</b>
              </div>
            )}
            <div className="hew-row">
              <span>{t('hew.status.overlay')}</span>
              <b className={overlayActive ? 'good' : ''}>
                {!desired ? t('hew.status.overlayDisabled') : overlayActive ? t('hew.status.overlayOn') : t('hew.status.overlayOff')}
              </b>
            </div>
            {cdp.port && (
              <div className="hew-row">
                <span>{t('hew.status.port', { port: cdp.port })}</span>
                <span className={`hew-signal ${attached ? 'good' : ''}`} aria-hidden="true" />
              </div>
            )}
          </div>
          {meta && (
            <div className="hew-meta">
              {t('hew.status.overlayMeta', {
                v: meta.version || '—',
                s: typeof meta.staticMessages === 'number' ? formatNum(meta.staticMessages) : '—',
                d: typeof meta.dynamicMessages === 'number' ? formatNum(meta.dynamicMessages) : '—',
              })}
            </div>
          )}
          {overlayMismatch && (
            <div className="hew-note warn">
              {t('hew.warning.overlayMismatch', { overlay: meta.version || '—', hew: hew.version || '—' })}
            </div>
          )}
          <div className="hew-toggle-row">
            <div>
              <div className="hew-toggle-title">{t('hew.toggle.title')}</div>
              <div className="hew-toggle-desc">{t('hew.toggle.desc')}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={desired}
              aria-label={desired ? t('hew.action.toggleOff') : t('hew.action.toggleOn')}
              className={`hew-switch${desired ? ' on' : ''}`}
              disabled={!!busy}
              onClick={() => act('set-overlay', { enabled: !desired })}
            >
              <span className="hew-switch-thumb" />
            </button>
          </div>
          <div className="hew-actions">
            {!running && (
              <button
                type="button"
                className="hew-btn primary"
                disabled={!!busy || !hew.installed || !platformSupported || otherRunning}
                onClick={() => act('launch')}
              >
                {busy === 'launch' ? t('hew.loading') : desired ? t('hew.action.launch') : t('hew.action.launchPlain')}
              </button>
            )}
            {running && attached && (
              <button type="button" className="hew-btn primary" disabled={!!busy} onClick={() => act('launch')}>
                {overlayActive ? t('hew.action.reapply') : t('hew.action.attach')}
              </button>
            )}
            {running && status.platform === 'win32' && (
              <button type="button" className="hew-btn" disabled={!!busy} onClick={() => act('close')}>
                {t('hew.action.close')}
              </button>
            )}
          </div>
          {running && !attached && <div className="hew-note warn">{t('hew.hint.runningNoDebug')}</div>}
          {running && attached && <div className="hew-note">{t('hew.hint.closeFirst')}</div>}
          {running && status.platform !== 'win32' && <div className="hew-note">{t('hew.hint.closeUnsupported')}</div>}
        </section>

        <section className="hew-card">
          <div className="hew-card-head">
            <h3>{t('hew.update.title')}</h3>
            <button type="button" className="hew-btn small" disabled={!!busy || downloading} onClick={() => act('check-update')}>
              {busy === 'check-update' ? t('hew.update.checking') : t('hew.update.check')}
            </button>
          </div>
          {!update && <div className="hew-note">{t('hew.update.source')}</div>}
          {update && (
            <div className="hew-update">
              {update.current && (
                <div className="hew-update-line">
                  {t('hew.update.current', { v: update.current })}
                  {update.latest && update.latest !== update.current ? ` → ${t('hew.update.latest', { v: update.latest })}` : ''}
                </div>
              )}
              {update.error && <div className="hew-note err">{t('hew.update.error', { msg: update.error })}</div>}
              {!update.error && !update.current && <div className="hew-note err">{t('hew.update.noCurrent')}</div>}
              {!update.error && update.updateAvailable && (
                <>
                  <div className="hew-note accent">{t('hew.update.available', { v: update.latest })}</div>
                  {downloading ? (
                    <div className="hew-progress">
                      <div className="hew-progress-bar"><span style={{ width: `${downloadPct === null ? 8 : Math.max(3, downloadPct)}%` }} /></div>
                      <div className="hew-progress-text">
                        {downloadPct === null ? t('hew.update.downloadingUnknown', { mb: downloadMb }) : t('hew.update.downloading', { p: downloadPct })}
                      </div>
                    </div>
                  ) : verifyingDownload ? (
                    <div className="hew-note accent">{t('hew.update.verifying')}</div>
                  ) : downloaded ? (
                    <>
                      <div className="hew-note good">
                        {t('hew.update.downloaded', { name: downloaded.filename || 'Hew setup', size: formatBytes(downloaded.size || 0) })}
                      </div>
                      {busy === 'install-update' && installPhase && (
                        <div className="hew-note accent">
                          {installPhase === 'verifying' ? t('hew.update.verifying') : installPhase === 'extracting' ? t('hew.update.extracting') : t('hew.update.installing')}
                        </div>
                      )}
                      <div className="hew-actions">
                        <button
                          type="button"
                          className="hew-btn primary"
                          disabled={!!busy || running}
                          onClick={() => act('install-update')}
                        >
                          {busy === 'install-update' ? t('hew.update.installing') : t('hew.update.install')}
                        </button>
                      </div>
                      {running && <div className="hew-note warn">{t('hew.update.closeHewFirst')}</div>}
                    </>
                  ) : (
                    <div className="hew-actions">
                      <button type="button" className="hew-btn primary" disabled={!!busy} onClick={() => act('download-update')}>
                        {t('hew.update.download')}
                      </button>
                    </div>
                  )}
                </>
              )}
              {!update.error && !update.updateAvailable && update.current && update.latest && (
                <div className="hew-note good">{t('hew.update.upToDate')}</div>
              )}
              {progress && progress.phase === 'error' && <div className="hew-note err">{progress.error}</div>}
              {update.notes && (
                <details className="hew-notes">
                  <summary>{t('hew.update.notes')}</summary>
                  <pre>{update.notes}</pre>
                </details>
              )}
              <div className="hew-source">{t('hew.update.source')}</div>
            </div>
          )}
        </section>

        {message && <div className={`hew-banner ${message.kind}`}>{message.text}</div>}
      </div>
    </div>
  );
}

function SkpBytesDocument({ bytes, byteLength, fileName, t, onRetry, embedded = false, readError = null }) {
  const [state, setState] = useState({ phase: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (readError || !bytes) {
      setState({ phase: 'error', message: readError || null });
      return undefined;
    }
    let cancelled = false;
    setState({ phase: 'loading' });
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const t0 = performance.now();
        const input = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes).slice();
        const doc = SkpFile.fromBuffer(input);
        const model = doc.parse();
        const t1 = performance.now();
        const scene = doc.buildScene();
        const t2 = performance.now();
        const glbBytes = toGLB(scene, { textures: true });
        const t3 = performance.now();
        const report = analyzeSkpModel(model, {
          scene,
          byteLength: typeof byteLength === 'number' && byteLength > 0 ? byteLength : bytes.byteLength,
          timings: { parseMs: Math.round(t1 - t0), buildMs: Math.round(t2 - t1), glbMs: Math.round(t3 - t2) },
        });
        const glb = glbBytes.buffer.slice(glbBytes.byteOffset, glbBytes.byteOffset + glbBytes.byteLength);
        if (!cancelled) setState({ phase: 'ready', report, glb });
      } catch (err) {
        if (!cancelled) setState({ phase: 'error', message: err && err.message ? err.message : String(err) });
      }
    }, 30);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [bytes, byteLength, reloadKey, readError]);

  const retry = () => {
    if (typeof onRetry === 'function') onRetry();
    else setReloadKey((k) => k + 1);
  };

  return (
    <div className={`skp-root${embedded ? ' is-embedded' : ''}`} data-dsh-skp-viewer={embedded ? 'better-sidebar' : 'true'}>
      <style>{CSS}</style>
      {state.phase === 'loading' && (
        <div className="skp-state" role="status" aria-live="polite">
          <div className="skp-spinner" aria-hidden="true" />
          <div className="skp-state-title">{t('loading.title')}</div>
          <div className="skp-state-sub">{fileName} — {t('loading.sub')}</div>
        </div>
      )}
      {state.phase === 'error' && (
        <div className="skp-state" role="alert">
          <div className="skp-state-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 2.8 19.2h18.4L12 3Z" />
              <path d="M12 9.2v4.6" />
              <circle cx="12" cy="16.5" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div className="skp-state-title">{t('error.title')}</div>
          <div className="skp-state-sub">{fileName} — {state.message ? (readError ? t('error.read') : t('error.hint')) : t('error.noBytes')}</div>
          {state.message && (
            <details style={{ maxWidth: '100%' }}>
              <summary style={{ cursor: 'pointer', color: 'var(--skp-text3)', fontSize: 10.5, marginBottom: 6 }}>{t('error.detail')}</summary>
              <pre className="skp-err-detail">{state.message}</pre>
          </details>
          )}
          <div className="skp-state-actions">
            <button type="button" className="skp-btn" onClick={retry}>{t('error.retry')}</button>
          </div>
        </div>
      )}
      {state.phase === 'ready' && (
        <SkpModelView report={state.report} glb={state.glb} fileName={fileName} t={t} />
      )}
    </div>
  );
}

export function SkpDocumentBody(props) {
  const t = useTranslator(props.t);
  const fileName = useMemo(() => fileNameFromAddress(props.resourceAddress), [props.resourceAddress]);
  const bytes = props.content && props.content.kind === 'bytes' ? props.content.data : null;
  return (
    <SkpBytesDocument
      bytes={bytes}
      byteLength={bytes ? bytes.byteLength : undefined}
      fileName={fileName}
      t={t}
    />
  );
}

function isAbsoluteViewerPath(p) {
  return /^[A-Za-z]:[\\/]/.test(p) || p.startsWith('\\\\') || p.startsWith('/');
}

/** Resolve a workspace-relative path against the session cwd, mirroring the host's native path spelling. */
function resolveViewerPath(cwd, path) {
  const raw = String(path ?? '');
  if (isAbsoluteViewerPath(raw)) return raw;
  const base = String(cwd ?? '').replace(/[\\/]+$/, '');
  if (!base) return raw;
  const sep = base.includes('\\') ? '\\' : '/';
  const rel = raw.replace(/^[\\/]+/, '').replace(/[\\/]+/g, sep);
  const parts = (base + sep + rel).split(sep);
  const prefix = [];
  let start = 0;
  if (/^[A-Za-z]:$/.test(parts[0])) {
    prefix.push(parts[0]);
    start = 1;
  } else if (parts[0] === '' && parts[1] === '' && sep === '\\') {
    prefix.push('', '');
    start = 2;
  } else if (parts[0] === '' && sep === '/') {
    prefix.push('');
    start = 1;
  }
  const out = [];
  for (let i = start; i < parts.length; i++) {
    const part = parts[i];
    if (part === '' || part === '.') continue;
    if (part === '..') { if (out.length > 0) out.pop(); continue; }
    out.push(part);
  }
  return prefix.concat(out).join(sep);
}

function viewerErrorText(error) {
  if (!error) return '未知错误';
  if (typeof error === 'string') return error;
  if (typeof error.message === 'string' && error.message) return error.message;
  try { return JSON.stringify(error); } catch { return String(error); }
}

function viewerBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data === null || data === undefined) return new Uint8Array(0);
  return new Uint8Array(data);
}

/**
 * Read the whole .skp through DSH's public workspaceFiles Remote. The default
 * call returns the complete file under the host's size cap; if the host
 * answers with a bounded window (eof=false), continue paging by byte offset.
 */
async function readWorkspaceSkpBytes(ctx, path, scope, signal) {
  const workspaceFiles = ctx && ctx.remote ? ctx.remote.workspaceFiles : null;
  if (!workspaceFiles || typeof workspaceFiles.readBytes !== 'function') {
    throw new Error('workspaceFiles.readBytes 不可用');
  }
  const sessionId = scope ? scope.sessionId : undefined;
  const resolved = resolveViewerPath(scope ? scope.cwd : undefined, path);
  let result = await workspaceFiles.readBytes(sessionId, resolved, {}, signal);
  if (!result || result.ok !== true) throw new Error(viewerErrorText(result && result.error));
  let value = result.value || {};
  const chunks = [viewerBytes(value.data)];
  let offset = chunks[0].byteLength;
  let total = typeof value.bytes === 'number' ? value.bytes : offset;
  let eof = value.eof !== false;
  let guard = 0;
  while (!eof && chunks[chunks.length - 1].byteLength > 0 && guard < 128) {
    result = await workspaceFiles.readBytes(sessionId, resolved, { range: { offset } }, signal);
    if (!result || result.ok !== true) throw new Error(viewerErrorText(result && result.error));
    value = result.value || {};
    const part = viewerBytes(value.data);
    if (part.byteLength === 0) break;
    chunks.push(part);
    offset += part.byteLength;
    if (typeof value.bytes === 'number') total = value.bytes;
    eof = value.eof !== false;
    guard += 1;
  }
  if (!eof) {
    throw new Error(`文件过大或读取被截断：已读取 ${offset} 字节${typeof total === 'number' ? ` / 共 ${total} 字节` : ''}。`);
  }
  let bytes;
  if (chunks.length === 1) {
    bytes = chunks[0];
  } else {
    bytes = new Uint8Array(offset);
    let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
  }
  return {
    bytes,
    byteLength: typeof total === 'number' && total >= bytes.byteLength ? total : bytes.byteLength,
    absolutePath: value.absolutePath || resolved,
  };
}

async function loadSkpForBetterSidebar(ctx, path, scope, signal) {
  try {
    const file = await readWorkspaceSkpBytes(ctx, path, scope, signal);
    return { ok: true, ...file };
  } catch (error) {
    return { ok: false, error: viewerErrorText(error) };
  }
}

/**
 * File-viewer component for better-sidebar's `registerFileViewer` extension
 * point. It receives the bytes returned by load() in props.customData and
 * reuses the exact same OpenSKP + three.js view as the native DSH preview.
 */
export function SkpFileViewerBody(props) {
  const rawT = useMemo(() => {
    try {
      return props.ctx && props.ctx.locale && typeof props.ctx.locale.bind === 'function'
        ? props.ctx.locale.bind(NS)
        : undefined;
    } catch { return undefined; }
  }, [props.ctx]);
  const t = useTranslator(rawT);
  const fileName = useMemo(
    () => fileNameFromAddress(props.path || props.title || 'model.skp'),
    [props.path, props.title],
  );
  const data = props.customData;
  const common = { fileName, t, onRetry: props.onReload, embedded: true };
  if (!data || typeof data !== 'object') {
    return <SkpBytesDocument {...common} bytes={null} />;
  }
  if (data.ok !== true) {
    return <SkpBytesDocument {...common} bytes={null} readError={data.error || '读取失败'} />;
  }
  return <SkpBytesDocument {...common} bytes={data.bytes} byteLength={data.byteLength} />;
}

export const name = ID;
export const inject = ['slots', 'locale', 'documentPreviews', 'remote', 'remote.workspaceFiles', 'sidebarRightTabs', 'sidebarRight'];

export function apply(ctx) {
  hostCtx = ctx;
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-skp-viewer: locale');
  ctx.effect(() => ctx.documentPreviews.register({
    id: ID,
    extensions: ['skp'],
    binaryExtensions: ['skp'],
    priority: 'extension',
    title: () => ctx.locale.bind(NS)('viewer.title'),
    loading: 'bytes-complete',
    wrap: false,
  }), 'dsh-skp-viewer: document preview metadata');
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document',
    key: ID,
    locale: NS,
  }, SkpDocumentBody)), 'dsh-skp-viewer: document body');

  // Hew integration: a right-sidebar tab that launches the official Hew
  // build, attaches the floating Chinese overlay and manages official updates.
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: HEW_TAB_ID,
    kind: HEW_KIND,
    title: () => ctx.locale.bind(NS)('hew.title'),
    guide: [{
      id: `${ID}:hew`,
      order: 60,
      title: () => ctx.locale.bind(NS)('hew.title'),
      description: () => ctx.locale.bind(NS)('hew.guide'),
    }],
  }), 'dsh-skp-viewer: Hew tab type');
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: HEW_TAB_ID,
    locale: NS,
  }, HewPanel)), 'dsh-skp-viewer: Hew panel body');

  // Optional integration: when dsh-better-sidebar is installed, claim .skp in
  // its file tree so its editor does not fall through to the text viewer.
  // ctx.inject waits for the optional service and tears the seat down if the
  // plugin is disabled or removed.
  if (typeof ctx.inject === 'function') {
    const seat = ctx.inject(['betterSidebar'], (injected) => {
      const sidebar = injected && typeof injected.get === 'function'
        ? injected.get('betterSidebar')
        : (injected ? injected.betterSidebar : undefined);
      if (!sidebar || typeof sidebar.registerFileViewer !== 'function') return undefined;
      return sidebar.registerFileViewer({
        id: `${ID}:file`,
        title: () => ctx.locale.bind(NS)('viewer.title'),
        exts: ['skp'],
        priority: 100,
        fetchStrategy: 'custom',
        load: (path, scope, signal) => loadSkpForBetterSidebar(injected, path, scope, signal),
        component: SkpFileViewerBody,
      });
    });
    ctx.effect(() => () => {
      try { if (seat && typeof seat.dispose === 'function') seat.dispose(); } catch { /* ignore */ }
    }, 'dsh-skp-viewer: better-sidebar file viewer');
  }
}
