---
name: hew-component-delivery
description: "Hew 主线建模与 .skp 交付规范（Kickoff 规格、组件树、共享实例、真实贴图、显式顺纹 UV、检查点与验收报告）"
---

# Hew Component Delivery（Hew 组件化建模 → 可手改 `.skp`）

本技能是 [sketchup-component-delivery] 的 **Hew 主线版本**。用于：用户给参考图或文字描述 → AI 用 Hew 建模 → 用户验收「结构是否正确、建模习惯是否正确」→ 通过后用户在 SketchUp 中手动修改。交付物是 **`.skp`**，同时保留 `.hew` 母版。原 `sketchup-component-delivery` 继续用于直接在原生 SketchUp 里整理/建模的旧路径；本技能用于 Hew 主线。

本技能随 `dsh-su-studio`（SU 建模工作台）仓库公开。文中提到的 `work/`、`tasks/`、`materials/`、`deliverables/` 都是具体项目里的工作目录，由 AI 在项目根目录下创建；不需要修改 Hew 本体。

## 0. 铁律（动第一笔几何之前）

1. **先 Kickoff，后建模**：动任何几何前先写 `work/spec.md`。至少包含：输入与假设、单位/坐标轴/原点/包围盒目标、部件树表（组件定义名、实木件对象名、数量、材质、标签、单件尺寸、放置 min 角）、材质与贴图登记表、验收计划。规格未写清不建第一块方料。
2. **单位与坐标**：Hew 一律米；+Z 向上；在 spec 固定原点与包围盒。不要用实例缩放改尺寸；每件按真实尺寸建实心体。
3. **组件纪律**：最终顶层只留 **1 个总成 ComponentInstance**；同款部件共享同一叶子 Component 定义；禁止把每个实例都做成独立定义；定义名/对象名必须有语义（如 `Bench Leg - Oak` / `Leg Solid - Oak`），不得留 `Group#0`、`Component 1`、`组“123”#1`、`Definition 4`。
4. **真实贴图**：砖、砖墙/瓷砖、木板/平台/梁/柱大面积表面、石材基座/檐口/压顶/铺装大面积表面、抹灰/金属屋面/地板等连续表面，必须用真实可加载贴图（base color），不得用纯色代替，也不得用海量微几何做缝。纯色例外必须逐条登记在 spec/报告。主立面贴图 1024–2048 px 或更高；贴图需按物理尺寸平铺（tile 尺寸登记）。
5. **方向性纹理必须显式指定 UV**：Hew 1.5.2 的默认投影会把横梁木纹竖走。木纹等有方向的贴图必须逐面 `material.position_texture`，并同时做「预览目视 + 导出回读」两项确认。
6. **交付格式**：Hew 导出 SKP 必须用 `format:"skp2020"`（SU 2022 直接无版本警告打开；默认导出可能是 26/27 容器会提示版本警告）。`.skp` 是交付物，`.hew` 是母版，另交预览 PNG、验收报告与机器可读 audit JSON。
7. **不依赖 SketchUp / dsh-su 做 AI 建模或终检**：Hew 主线只用 `hew-cli`（无头 run/dispatch 即可）；不启动 SU、不连 dsh-su 做常规检查。真实 SU 仅开发期一次性验证导出链。最终验收由用户接手在 SU 手动修改时完成。
8. **诚实报告偏差**：Hew 1.5.2 的 SKP 导出器有限制（见 §4），必须写入验收报告；不得把未做到的项目写成通过，不得声称最终 SKP 在 SU 打开过除非真的打开过。

## 1. 流水线

### 阶段 A — Kickoff
- 读需求/图；明确单件尺寸、数量、共享关系、材质分区、是否允许 v1 省略倒角等。
- 写 `work/spec.md`；后续任何设计变更先改 spec 再改脚本。
- 建立目录：`work/`、`work/checkpoints/`、`materials/`、`tasks/`、`deliverables/`。

### 阶段 B — 实木/实体建模（Hew）
- 用 `hew-cli run build.jsonl --out out.hew` 生成模型；脚本可用 Node `spawnSync` 调用 `hew-cli`。可把插件自带的 `vendor/hew/win-x64/hew-cli.exe` 加入 `PATH`，或通过 `HEW_CLI` 环境变量指定可执行文件路径。
- 每个部件：`sketch.draw_rect` → `solid.extrude` 等形成封闭实心体；建在临时 ground 位置避免重叠；`entity.rename {id:obj,name:"<实体对象名>"}`。
- 校验 `doc.health`：所有 Object watertight，无 open/non-manifold。
- 保存检查点 `01-...hew`。

### 阶段 C — 组件化、共享实例、总成
Hew 1.5.2 实测流程（在同一个 `hew.doc.transact` 或分批事务中）：
1. `hew.component.create {members:[objId]}` → 返回 `{component:"cmp_…", instance:"ins_…"}`。成员可为 object/group/instance id；把多个已放置实例折进父组件即得到真正嵌套 Component 定义。
2. `hew.entity.rename {id:"cmp_…", name:"<组件定义名>"}`（改定义名）；`hew.entity.rename {id:"ins_…", name:"<实例名>"}` 可单独改实例名。**先 rename object 再 create**，SKP 中叶子载体 Group 名会取 object 名。
3. `hew.component.rebase {id:"cmp_…", origin:<min角>, x:[1,0,0], y:[0,1,0]}` 把定义局部原点挪到 min 角；原实例位置由 Hew 自动补偿。
4. 原实例移到目标位置：`hew.entity.move {ids:["ins_…"], translation:[dx,dy,dz]}`。副本用 `hew.component.place {component:"cmp_…", pose:{translation:[x,y,z]}}`，其 translation 是**绝对**世界 min 角，不是相对原实例。
5. 全部叶子实例就位后，`hew.component.create {members:[全部叶子实例 id]}` 折成顶层总成并 rename。`query.scene` 确认顶层唯一实例、`groups:0, objects:0`。
- 保存检查点 `02-...hew`、`03-...hew`、`04-assembly.hew`。

### 阶段 D — 真实材质、贴图、显式 UV、标签
1. 贴图准备：在 `materials/` 放原创或合法授权 PNG（如用 Pillow+numpy 程序化生成无缝木纹/砖纹）；登记来源/授权/像素/物理 tile。不要用纯色顶替。
2. `hew.material.create {name:"MAT-…", texture:{path:"<绝对路径，正斜杠>", world_size:[w_m,h_m]}, ...}`（字段以 `hew_capabilities` 为准）；`hew.material.paint {id:"cmp_…", material:"mat_…", scope:"definition"}` 让同定义全部实例共享材质。SKP 回读时材质可能落在叶子载体实例上，OpenSKP `buildScene` 会解析继承。
3. **UV pins（关键）**：对每个已上材质的实心件 `hew.query.faces {object:"obj_…"}` 取面（含 `plane.normal`、`centroid`）。对每个面算 `pins` 并调用 `hew.material.position_texture {face:{object:"obj_…", at:centroid}, pins:{origin,u,v}}`。
   - `origin / u / v` 是**三个角点坐标**，不是两个方向向量！`u点 = origin + 沿纹理宽度一个 tile 的向量`，`v点 = origin + 沿纹理高度一个 tile 的向量`；三者投影到面平面。写错成向量会出现斜纹/错向。
   - 方向性贴图（木纹长轴沿图像 U）：非端面令 U 向量 = 木件长轴单位向量 × tileU（腿沿 +Z、长横梁/座板/横撑沿 +X、侧望板沿 +Y）；V 向量 = normalize(cross(面法线, U方向)) × tileV。端面（|dot(normal, grain)|>0.9，法线平行木纹轴）改用截面稳定基，例如腿端面 U 沿 X、座板端面 U 沿 Y、侧望板端面 U 沿 X。
   - origin 可取 `centroid - 0.5*U向量 - 0.5*V向量`（让一个 tile 居中于面）；允许超出面边界，投影后重复平铺。
   - 建议整批 pins 放在一个事务，标签 `UV grain along every timber length`；失败会整体回滚，读拒绝原因调整 locator/坐标。
4. 标签：`hew.tag.create {path:["Frame"]}` 等；**每个实例单独** `hew.tag.assign {id:"ins_…", path:["Frame"]}`（同定义其他实例不会自动继承，必须逐个 assign）。SKP 回读为各实例 layer。
5. 保存检查点 `05-...hew`；渲染预览 `hew.view.snapshot {view:"iso", width:1600, height:1200, background:"#f2efe9", path:"…preview.png"}`。

### 阶段 E — 导出与验证
- 复制最终 `.hew` 到 `deliverables/<name>_v1.hew`；`hew-cli dispatch hew.doc.export '{"format":"skp2020","units":"m","path":".../<name>_v1.skp"}' --file deliverables/<name>_v1.hew`（具体参数以 capabilities 为准；`format:"skp2020"` 是硬要求）。导出时不要意外改写母版；导出后核对母版 hash。
- 机器验收（必做，纯只读，不启动 SU）：
  1. `audit_hew`：`query.scene`、`query.occurrences`、`doc.health`、`query.measure` → `work/audit-hew.json`。
  2. `audit_skp`：在项目内安装 `openskp@1.11.0`（`npm install openskp@1.11.0`），用它解析交付 `.skp`，提取 definitions/instances/materials/textures、`analyzeSkpModel` 结构体检、`buildScene()`；将嵌入贴图导出核对字节/哈希 → `work/audit-skp.json`。把审计脚本放在项目的 `tasks/audit_skp.mjs` 便于重跑。
  3. `audit_uv`：对 `scene.glbPrimitives` 中每个沿木纹面，比较同一条木纹线上两顶点：`dU/ds` 应 ≈ `1/tileU` 每米，`dV/ds≈0` → `work/uv-audit.json`。**注意**：`glbPrimitives.indices` 同时含生成的反面三角形，先排除 `backTriangles` 里的三角形索引，只统计前向面，否则误报 dV 很大。把 UV 审计脚本放在项目的 `tasks/audit_uv.mjs` 便于重跑。
  4. 目视最终预览 PNG：材质是否显示、木纹/砖缝方向、比例、有无明显破面/漏贴。
- 真实 SketchUp：不做常规门禁。仅当导出链/贴图能力尚未验证时做一次性开发验证（隔离 profile/端口、副本、不碰用户文档）。最终 `.skp` 是否在 SU 打开由用户接手验收；报告如实写「未在真实 SU 打开最终件，仅 OpenSKP/GLB 回读 + 预览验证」或实际结果。

### 阶段 F — 交付与用户验收
- 交付目录标准布局：
  - `deliverables/<Project>_v1.hew`（母版）
  - `deliverables/<Project>_v1.skp`（交付件，skp2020 容器）
  - `deliverables/<Project>_v1_preview.png`
  - `deliverables/验收报告-v1.md`
  - `materials/` 原始贴图；`work/spec.md`、`work/checkpoints/`、`work/audit-hew.json`、`work/audit-skp.json`、`work/uv-audit.json`、`work/extracted-textures/`；`tasks/` 可重跑脚本。
- 验收报告必须含：交付清单（大小/SHA-256）、规格与部件树、Hew 源实测、SKP 回读实测与结构体检逐项结果、几何/水密/包围盒/体积、材质贴图（像素/字节/物理 tile/来源授权/嵌入一致性）、UV 实测与预览目视、标签清单、**已知限制与偏差**、复现命令、用户如何接手手改。
- 给用户的验收引导：打开 `.skp` → 顶层应只有一个总成 → 进入应看到共享组件实例 → 改一个定义同款全变 → 标签可开关 → 真实贴图顺纹。通过后用户直接手改；若不通过，AI 改 spec/脚本重建 v2，不在用户手改文件上继续自动生成。

## 2. Hew 1.5.2 能力映射（实测）

| 规范项 | Hew 原生 | 备注 |
|---|---|---|
| 实体水密、布尔、测量 | 可 | `doc.health`、`query.measure`、`solid.union/subtract` 等 |
| 组件定义/共享实例/嵌套/命名 | 可 | `component.create/place/rebase`、`entity.rename`、`entity.move` |
| 标签/图层 | 可 | `tag.create` + 逐实例 `tag.assign` |
| 真实贴图 base color | 可 | `material.create` texture + paint；SKP 只保留 base color 等，不保留 PBR 金属度/粗糙度 |
| 显式 UV（方向/物理尺寸） | 可，必须手动指定 | `material.position_texture` 三角点 pins；默认投影对横梁木纹错向 |
| 多文档/无头批处理 | 可 | `hew-cli run/dispatch --file`；不依赖桌面打开/插件 |
| SKP raw Group=0 | **不可（导出器限制）** | 每个 solid Object 被包成命名叶子 Group 放在叶子 Component 内；Hew 源 groups=0；SKP 仅允许这一种命名载体 Group，并在报告声明 |
| SKP 版本兼容 | 可（选对格式） | 必须 `format:"skp2020"`；默认 26/27 容器在 SU2022 有版本警告 |
| PBR 参数保留 | 未验证/不交付 | 不把 PBR 写入验收范围；需要时单独验证 |

## 3. 验收硬指标（Hew 主线）

**结构**
- Hew 源：`components = 叶子定义数 + 1`、`groups=0`、`objects=0`（全部折叠后）、顶层实例数=1、实例计数与 spec 一致、无自动名定义。
- SKP 回读：顶层唯一非 Group Component；共享计数正确；无空定义/未使用定义/自动名/根层游离几何；raw Group 仅限每个叶子定义恰好 1 个的命名载体（若出现其他 Group 或自动名 Group 即不通过）。结构体检 `no-raw-groups` 会报 warn，这是预期偏差，需在报告解释而非隐藏。
**几何**
- 每个实木件 `watertight=true`；`doc.health` 无 open/non-manifold；Hew bbox 与 spec 一致；OpenSKP 回读尺寸与 Hew 一致（注意 OpenSKP/glTF 输出是 Y-up，顺序会重排）；体积与按件计算一致。
**材质/贴图/UV**
- 必用真实贴图的部位逐项覆盖；无未登记纯色例外；嵌入贴图字节/哈希与源 PNG 一致或可正常加载；像素满足要求；物理 tile 与 world_size 一致。
- 所有带贴图叶子面 `position_texture` 生效（默认投影面数 0）；方向性纹理沿纹线 dU/ds=1/tile、dV/ds≈0；预览目视顺纹；端面基可说明。
**交付**
- `.skp` + `.hew` + preview + report + audit JSON + 可重跑脚本齐全；SKP 为 skp2020 容器；报告含偏差/限制/未验证项与 SHA-256。

## 4. 常见坑速查

- `position_texture.pins.u/v` 是角点，不是向量 → 斜纹/错向。
- 只 paint 不 position → 默认投影让横梁木纹竖走。
- `tag.assign` 不自动继承 → 逐实例赋值。
- `component.place` 的 translation 是绝对定义放置，不是相对移动；原实例移动用 `entity.move`。
- `material.paint` 用 definition scope 给全部实例；若只改单实例用 instance scope（但共享定义一般应全改）。
- Hew 文档 `instances` 汇总数可能只报顶层；总 placement 以 `query.occurrences` / OpenSKP 为准，报告写清楚口径。
- OpenSKP `Material.texture.width/height` 是物理 tile 尺寸（英寸），**不是像素尺寸**；像素读 PNG IHDR 的宽高。OpenSKP 的 `model.units` 对经典 skp2020 可能为 null，不要误报单位丢失，Hew 源与几何尺寸为准。
- OpenSKP `glbPrimitives.indices` 包含背面生成三角形（`backTriangles` 列出背面三角形序号）；UV 统计必须排除背面，否则得到假的 dV≠0。
- `hew-cli dispatch` 修改 `--file` 会写回；只读查询请用单独副本或确认不会改文件；导出后核对母版 SHA-256。
- 不要拿 SU 原生 benchmark 的「中文自动名 Group」当范例；那是性能样本不是交付规范样本。
- 最终交付件以用户能接手手改为先：实木件保持独立实体、定义名语义化、同款共享；不要为了视觉布尔融合牺牲可编辑性，除非 spec 明确要求。
