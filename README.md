## ChatUniTest_Solidity2

- 安装requirements.txt里面的依赖
- 需要配置mysql数据库，新建数据库：smartcontracts
- 我是用的ollama调用的qwen3-coder:30b-a3b-fp16模型

### 整体思路：
- 获取solidity项目代码(project_dir) → 解析源码提取library /合同 / 签名 / 参数 / 返回值等 →导出 JSON 到 class_info + 存入 MySQL（class/method 表）→将存储在数据库中的 library /合同 元信息 导出为 JSON 文件，按不同 上下文维度（direction_1/direction_3/raw_data）”组织数据(数据存放在dataset_dir)→把方法信息（参数类型、返回值、方法功能）拼接成 Prompt（prompt文件夹里solidity开头的）→ 调用大模型生成 truffle 测试用例（在result_dir里生成）→编译执行测试用例进行迭代修复→ 最后执行编译计算覆盖率

- results_batch文件夹里存储的是进度（避免重复解析等，若已经完成则会跳过，主要是想用于后期遍历整个项目文件的时候，中断能继续进行）
- ！！！注意：如果需要再次对sol文件生成测试用例，则需要删除results_batch对应的项目文件夹（因为为了防止重复解析源代码，每次执行run.py会对数据库执行drop_table操作，删除里面的method 和 class 表）

- 目前是可以在results_batch生成测试用例文件，其中temp文件夹里会执行测试用例，但目前还没有成功执行测试用例，报错如下：
ERROR - TRUFFLE_TEST_FAILED
Error: Could not find artifacts for SecureAuction from any sources

### 负责整个流程
- **执行：python3 src/run.py**

- `SolAR/` — 项目源码目录（每个子目录为一个 Solidity 项目）

- `dataset_Solidity/` — 数据集目录，脚本会向这里导出生成的 JSON、测试用例等

- `results_Solidity/` — 生成执行的结果目录（每次 scope_test 会产生一个带时间戳的目录），每个运行结果子目录包含：
	- `temp/`：脚本或运行时在临时位置生成的 Truffle 测试文件（例如 `*_test.js`）、npm 日志、truffle/hardhat 运行日志等。
	- `*_raw_*.json`：生成/分析的元信息与输出（供后续分析使用）。


- `src/` — 主控制与工具代码：
	- `src/run.py`：解析/导出（export）、生成测试用例、执行和覆盖率计算整个流程。
	- `src/export_data.py`：负责把解析出的合约/方法/上下文导出为 JSON（写入 `dataset_Solidity/`）。
	- `src/solidity_runner.py`：与 Truffle调用链路相关的辅助脚本（用于在生成测试上运行本地测试或远程 runner）。
	- `src/tools.py`：常用工具函数（I/O、路径解析、日志写入等）。


**主要流程**

- 解析与导出（Parse → Export）
	- 目的：把原始合约信息（合约名、函数签名、事件、注释等）抽取为结构化数据供生成器使用。
    - `src/task.py`： 检测项目中是否含 .sol 文件；若是则调用 SolidityParser 提取类 / 合约元数据并把结果写到 class_info的json 文件
    -`src/solidity_parsera.py`: SolidityParser解析Solidity，从json文件中解析类 / 方法元数据，调用 database.py将解析结果写入数据库的class和method两张表
	- `src/export_data.py`:从 DB 导出三种 json(d1/d3/raw), 存在dataset_dir里。

- 生成测试
	- 基于导出的数据和生成模型（如 LLM）合成 JavaScript 测试文件（Truffle/Mocha 风格）。
	- `src/run.py`： `generate_tests()` 会读取 `dataset_Solidity/` 中的 JSON 文件，结合 `prompt/` 里的模板，调用模型 API 生成测试代码，并把结果写入 `results_Solidity/.../temp/` 下。
    - `src/askGPT.py`：调用LLM生成测试用例，并进行执行来实现迭代修复
    - `src/solidity_runner.py`:（和你写的HITS代码类似）Solidity 合约的测试执行、依赖环境搭建(truffle-config.cjs/truffle-config.js、.solcover.cjs)、测试覆盖率计算
        - start_single_test执行单个测试文件
        - start_all_tests执行所有测试文件

- 两种执行方式
    - 复制生成的测试到运行目录
        - 在主项目下运行：把生成的 `.js` 文件复制回 `SolAR/<Project>/test/` 下并在项目根运行 `truffle test`。
    
	- 临时隔离运行：在 `results_Solidity/.../temp` 下创建最小 Node/Truffle 环境（`package.json`, `node_modules`, `truffle-config.cjs`），在该临时目录中运行测试与覆盖率。

- 编译与测试执行（Truffle，手动实现？好像可以在配置好truffles需要的配置文件后手动执行下面的目录实现了覆盖率的结果）
	- 执行命令：
		```bash
		npx truffle compile --config truffle-config.cjs
		npx truffle test --config truffle-config.cjs
		```
	
- 覆盖率（solidity-coverage）
	- 运行命令：
		```bash
		npx truffle run coverage --config truffle-config.cjs
		```
	- 产物：`coverage/` 目录（包括 `coverage.json`），同时脚本会把 stdout/stderr 写入 `truffle_run_logs/` 供分析。

