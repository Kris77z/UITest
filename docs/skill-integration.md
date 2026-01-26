# Agent Skills 在测试产品中的集成指南

目标：把「react-best-practices」和「web-design-guidelines」的能力接入测试产品，用于计划生成和评审；忽略部署类 skill（vercel-deploy-claimable）。

## 1. 什么时候触发
- **UI/可访问性审查**：出现 “检查 UI/Review UI/可访问性/设计规范/UX” 等关键词时，加载 web-design-guidelines。
- **React/Next 性能与代码质量**：出现 “React/Next/性能/优化/重渲染/数据获取” 等关键词时，加载 react-best-practices。
- **部署相关**：当前产品不做部署，禁用 vercel-deploy-claimable。

## 2. 如何注入到提示
- 在系统提示或用户提示前置一段「skill 提示」，说明哪些 skill 被启用，并将 skill 的核心检查点摘要拼接到提示中。  
- 建议结构（示例）：  
  - `Active skills: web-design-guidelines (可访问性/性能/交互), react-best-practices (数据获取/渲染/包体积)。请基于这些规则审查/生成测试计划。`
- 确保最终 JSON schema/产出格式不变，只增强内容。

## 3. 安装与配置建议
- 不需要在模板里写部署命令；在测试场景中只需安装审查相关技能：  
  - `npx add-skill vercel-labs/agent-skills`（会包含上述两个 skill；部署 skill 可在运行时忽略）。  
- 如果你们已有自定义插件目录，可将 skill 安装路径加入加载列表，或直接把 skill 内容同步到内部存储。

## 4. 产品内开关
- 在 UI 或配置里提供 skill 选择/禁用开关：默认开启 UI/React 审查，默认关闭部署。
- 在执行日志中标注本次启用的 skill 及其版本，便于复现。

## 5. 与测试计划/报告的结合
- 计划生成：在分析/场景中自动引用启用 skill 的检查点（如 aria/role、懒加载、减少 waterfall）。
- 执行/报告：在断言失败时提示对应 skill 规则名称，帮助定位问题。

## 6. 为什么不把安装命令写入模板
- 模板的作用是生成提示/计划，安装属于环境准备；与其把安装命令硬编码在提示，不如在安装脚本/README 中注明，运行环境准备完毕后，提示中只声明「已启用哪些 skill」。
