# LAI Gateway

[English](README.md) | 简体中文

LAI Gateway 是面向 LAI 项目中 MQ 驱动的多 Agent 系统设计的可扩展组件。你可以添加 Agent 角色、配置预设和工具权限，通过 DeepSeek Harness（DSH）接入插件能力，并使用每个预设的 JSON Schema 约束业务返回结果。

仓库内置 **IQE Reviewer 6a**，作为可直接配置的独立修复验证 Agent。Gateway 提供执行与消息投递基础设施，预设定义评审职责和报告契约。

## 可配置能力

| 能力 | 配置内容 |
| --- | --- |
| Agent 角色 | 将每个接收订阅绑定到一个固定预设和回复目的地。 |
| Agent 预设 | 配置模块化系统提示词、模型、推理强度、可选工具和输出 Schema。 |
| 工具权限与技能 | 为每个 Agent 选择可用工具和可复用指令。 |
| 模型服务 | 接入模型 API，并让预设使用对应模型目录。 |
| 插件扩展 | 通过 DSH 扩展框架集成更多工具和服务。 |
| 消息契约 | 用协议适配器处理消息封装，用预设 Schema 定义业务返回字段。 |

```mermaid
flowchart LR
    MQ["MQ 任务订阅"] --> Roles["Agent 角色"]
    Roles --> Presets["Agent 预设"]
    Presets --> Agent["DSH Agent 执行"]
    Prompt["系统提示词与模型"] --> Presets
    Tools["允许的工具与技能"] --> Presets
    Plugins["DSH 插件能力"] --> Tools
    Agent --> Report["report_result"]
    Schema["预设输出 Schema"] --> Report
    Report --> Reply["按协议封装的 MQ 回复"]
```

不同角色可以使用不同的业务返回字段。当前支持 `orchestrator_v4`、`orchestrator_v1` 和 `raw_json`；接入其他协议需要实现相应适配器。参见[协议契约](docs/protocol.md)和[插件文档](plugins/orchestrator-interpreter/README.md)。

## 内置 IQE Reviewer 6a

Gate 6a 审阅 Agent 4a 的修复与 Agent 5a 的验证结果：检查修复、测试结果和证据，独立评估回归风险，最终批准修复、请求补充信息，或说明需要返工的内容。

| 决策 | 含义 |
| --- | --- |
| `approve` | 证据支持原始故障已解决，回归风险已得到充分处理。 |
| `needs_info` | 需要补充具体证据或验证，才能形成有依据的判断。 |
| `reject` | 证据证明故障尚未解决，或修复引入了不可接受的回归。 |

报告要求包含 `verdict`、`reason_code`、`requested_info`，以及四项检查：`patch_traceability`、`original_failure_resolution`、`regression_coverage` 和 `evidence_consistency`。证据引用为可选项。Reviewer 负责评审判断；修复实现、验证执行和工作流路由分别由对应参与方负责。

预设作为[项目定义](plugins/orchestrator-interpreter/project-presets/iqe-reviewer-6a.json)随仓库提供，包含提示词、33 个可选工具和专用输出 Schema。新安装会自动加载并继承 DSH 默认模型。系统预设可编辑、不可删除，重启或拉取更新后保留已保存的用户修改。角色配置可以通过 `project:iqe-reviewer-6a` 引用它，无需硬编码实例内的预设 ID。

参见 [Reviewer 6a 设计与报告契约](docs/reviewer-6a.md)，或查看[八个 Agent 评测用例](examples/agent-test-cases/README.md)。

## 任务与结果数据流

```mermaid
sequenceDiagram
    participant O as 编排器
    participant Q as MQ
    participant G as LAI Gateway
    participant A as Agent
    participant R as report_result
    O->>Q: 发布任务
    Q->>G: 投递任务
    G->>G: 校验协议、标识和 TTL
    alt 已有持久化响应
        Note over G: 复用已保存的响应
    else 新任务执行
        Note over G,A: 角色、预设、工具和插件
        G->>A: 使用完整任务 JSON 执行
        loop 直到报告被接受或执行结束
            A->>R: 提交业务 JSON
            R->>R: 校验输出 Schema
            alt 报告无效
                R-->>A: accepted:false 和校验错误
            else 报告有效
                R-->>A: accepted:true
            end
        end
        Note over A: 最终 Markdown 总结
        A-->>G: 已接受的业务报告
        G->>G: 构建并持久化协议响应
    end
    G->>Q: 发布 JSON 回复
    alt 发布已确认且未收到 mandatory return
        Q-->>G: 发布确认
        G->>Q: ACK 输入消息
        Q-->>O: 投递回复
    else 发布失败或消息被退回
        Note over Q,G: 输入消息保持未确认，等待重新投递
    end
```

`report_result` 始终对 MQ worker 可用，不受可选任务工具清单影响。无效提交不会被接受；已接受的报告不可替换。模型最终文字作为 Markdown Summary 展示，不能替代结构化业务报告。

业务决策与投递状态彼此独立：`reject` 和 `needs_info` 都可以是成功执行的报告。Gateway 先持久化响应，再发布消息，并在收到发布确认后 ACK 输入消息。投递语义为 **at least once（至少一次）**，下游消费者必须按结果消息 ID 去重。参见[架构与投递保证](docs/architecture.md)。

## 快速启动

需要 Node.js >=24.9、仓库固定的 DSH `0.2.2-rc.1`。MQ 任务需要 RabbitMQ，Agent 执行需要支持工具调用的模型。

```sh
npm install
npm start -- --no-open
```

打开启动器输出的 **LAI Gateway** 身份认证启动链接。默认地址为 `http://127.0.0.1:3080/`。浏览器首次认证访问 Dashboard 时会进入配置向导，之后可以从 **About -> Open configuration wizard** 再次打开。

1. 在 **Connections -> Model Providers** 配置模型，或使用 DSH 默认模型。
2. 在 **Connections -> MQ Connection** 配置已有 Broker。
3. 在 **Agents -> Agent Presets** 检查 **IQE Reviewer 6a**，或创建其他预设。
4. 添加角色，设置已有接收队列、固定预设、回复目的地和回复适配器。
5. 配置就绪后，启用 MQ 订阅、消息处理及对应角色。

新部署默认关闭 MQ 消息处理。队列、绑定和权限由编排层或 Broker 管理员预置。参见[配置指南](docs/guide.md)。

## 通过命令行配置

[部署示例](examples/deployment/deployment.yml)引用内置 Reviewer 6a 预设。先将它复制到被 Git 忽略的私有文件，再修改 Broker、队列和启用状态：

```sh
mkdir -p .runtime
cp examples/deployment/deployment.yml .runtime/deployment.yml
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch .runtime/deployment.yml --no-open
```

也可以通过 Shell 变量传入文件路径：

```sh
export LAI_CONFIG_FILE="$PWD/.runtime/deployment.yml"
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch "$LAI_CONFIG_FILE" --no-open
```

`LAI_CONFIG_FILE` 通过命令行显式传给 `--patch`。示例中的 MQ、消息处理和角色均保持关闭。`REVIEWER_DSH_HOME` 选择独立的 DSH 配置目录，凭据和运行数据保存在被 Git 忽略的 `.runtime/` 中。被 `--patch` 覆盖的设置，在覆盖生效期间通过该文件管理。

完整步骤见[启动配置覆盖、优先级、启用与配置检查](docs/guide.md#configure-from-the-command-line)。

## Web 工作区

| 页面 | 用途 |
| --- | --- |
| **Dashboard**（`/`） | 展示连接就绪状态、活动执行数量、运行中任务和近期事件。 |
| **Runs**（`/runs`） | 搜索执行记录，查看最终 Markdown **Summary**、按时间排列的 **Turns**，持久化 JSON **Response**，以及任务使用的 **Prompt** 版本快照。 |
| **Agents -> Agent roles** | 配置队列与预设的固定绑定，查看实时 MQ 订阅状态。 |
| **Agents -> Agent Presets** | 通过卡片及编辑器配置 **General**、**System prompt**、**Output** 和 **Optional tools**。 |
| **Agents -> Skills** | 管理可复用指令，浏览 DSH 技能目录。 |
| **Connections** | 配置 **MQ Connection** 和 **Model Providers**。 |
| **Debug** | 查看原始消息、执行错误、发布确认和输入 ACK。在 About 中开启菜单入口。 |
| **About** | 查看实际软件包及运行时版本，手动进入配置向导。 |
| **DSH**（`/dsh/`） | 访问原生会话、工作区和插件配置。 |

页面自动更新；编辑角色或预设时暂停配置轮询。Runs 以只读方式获取历史，不会恢复或重新执行 Agent。DSH 原生 LAI Gateway 配置页与 Arco 工作区共用经过身份认证和版本校验的设置 API。参见[界面配置与运行行为](docs/guide.md)。

## 文档与示例

以下详细指南目前以英文提供。

| 主题 | 入口 |
| --- | --- |
| Reviewer 职责、检查项和决策 | [IQE Reviewer 6a](docs/reviewer-6a.md) |
| Web 配置与启动配置覆盖 | [配置指南](docs/guide.md) |
| 提示词分段、预览与任务版本快照 | [模块化提示词](docs/prompt-sections.md) |
| 必填字段与报告接受机制 | [输出 Schema](docs/output-schema.md) |
| MQ headers、消息封装和回复目的地 | [协议](docs/protocol.md) |
| 持久化、重新投递和仓库结构 | [架构](docs/architecture.md) |
| 在其他 DSH 配置中安装插件 | [插件安装](plugins/orchestrator-interpreter/README.md#install-in-an-existing-dsh-profile) |
| 添加随项目分发的预设 | [项目预设定义](plugins/orchestrator-interpreter/project-presets/README.md) |
| 部署、协议、报告及评测夹具 | [示例索引](examples/README.md) |
| 自动化检查与真实 Broker 测试 | [测试说明](docs/testing.md) |

## 开发

仓库包含一个插件 `@lai/orchestrator-interpreter` 和 Arco Web 应用。MQ 传输、预设与共享设置属于插件内部模块。根应用、插件和 Web 工作区的版本保持同步。

```sh
npm run typecheck
npm test
npm run test:integration
```

真实 MQ 测试按需显式启用，并使用隔离队列。请遵循[测试说明](docs/testing.md)、[项目规则](AGENTS.md)和[更新记录](CHANGELOG.md)。凭据、启动 token、数据库和生成文件不应提交到 Git。
