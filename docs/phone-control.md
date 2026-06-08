# Phone-Control

基于 ADB 的 Android 手机自动化框架，通过视觉语言模型（VLM）实现 AI 驱动的手机操作，同时支持预定义坐标的盲操作工作流。

## 两种运行模式

### AI 模式
截图 → VLM 分析界面 → 模型输出操作指令 → ADB 执行，循环直到任务完成。适合需要理解屏幕内容的复杂任务。

```bash
python main.py --base-url <模型API地址> --model <模型名称> "打开美团搜索附近的火锅店"
```

### 工作流模式（盲操作）
通过 YAML 文件定义固定坐标操作序列，不依赖 AI 模型。适合流程固定、坐标已知的重复性任务。也支持 AI 步骤和固定步骤混合编排。

```bash
# 纯固定步骤（无需模型）
python run_workflow.py workflows/example_album.yaml

# 混合模式（含 AI 步骤）
python run_workflow.py workflows/example_hybrid.yaml \
    --base-url $PHONE_AGENT_BASE_URL \
    --apikey $PHONE_AGENT_API_KEY \
    --model $PHONE_AGENT_MODEL

# 查看可用工作流
python run_workflow.py --list
```

## 项目结构

```
phone_agent/           # 核心框架
├── device_factory.py  # 设备工厂，全局单例，入口 API
├── actions/handler.py # ActionHandler，执行 Tap/Swipe/Type/Back/Home 等操作
├── adb/screenshot.py  # 截图模块，返回 Screenshot 对象
├── adb/device.py      # ADB 设备控制
├── model/client.py    # VLM 模型客户端（OpenAI 兼容 API）
└── config/            # 配置文件（支持的应用、系统提示词）

workflow/              # 工作流引擎
├── engine.py          # WorkflowRunner，解析 YAML 执行步骤
└── actions.py         # 扩展动作（ADB 命令、断言）

workflows/             # YAML 工作流定义（在此目录编写工作流）
detection/             # 页面截图检测脚本
utils/                 # 工具函数（坐标转换、模拟人手点击等）
run_workflow.py        # 工作流 CLI 入口
main.py                # AI 模式 CLI 入口
```

## 环境准备

### 1. Python 环境

Python 3.10 及以上版本。

### 2. ADB 安装

下载官方 ADB [安装包](https://developer.android.com/tools/releases/platform-tools?hl=zh-cn)，解压并配置环境变量：

```bash
# macOS（假设解压到 ~/Downloads/platform-tools）
export PATH=${PATH}:~/Downloads/platform-tools

# Windows 参考教程：https://blog.csdn.net/x2584179909/article/details/108319973
```

### 3. Android 设备配置

- Android 7.0+ 设备，启用 `开发者模式` 和 `USB 调试`
- 部分机型需同时启用 `USB 调试（安全设置）`

![权限](resources/screenshot-20251209-181423.png)

### 4. 安装 ADB Keyboard（用于文本输入）

下载 [ADB Keyboard APK](https://github.com/senzhk/ADBKeyBoard/blob/master/ADBKeyboard.apk) 安装到设备，并在 `设置 → 输入法` 中启用。

## 初始化部署

### 1. 克隆仓库

```bash
git clone https://tongtong-cn-shanghai.devops.aliyuncs.com/codeup/AI/phone-control.git
cd phone-control
```

### 2. 创建虚拟环境

```bash
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
```

### 3. 安装依赖

```bash
pip install -r requirements.txt
pip install -e .
```

### 4. 配置模型服务

在项目根目录创建 `.env` 文件：

```bash
PHONE_AGENT_BASE_URL=<内部模型API地址>     # 例如 http://xxx.xxx.xxx.xxx:8000/v1
PHONE_AGENT_MODEL=<模型名称>               # 例如 phone-model
PHONE_AGENT_API_KEY=<API Key>              # 如不需要可留空
PHONE_AGENT_DEVICE_ID=                     # 留空则自动检测
```

### 5. 验证 ADB 连接

```bash
# USB 连接手机，手机上点击「允许 USB 调试」
adb devices
# 应输出设备列表，如：
# List of devices attached
# XXXXXXXX    device
```

如果 `adb devices` 显示空列表或 unauthorized：
1. 检查手机上是否弹出授权框，点击「允许」
2. 检查 USB 调试是否开启
3. 尝试更换数据线或 USB 接口
4. 执行 `adb kill-server && adb start-server` 后重试

### 6. 验证部署

```bash
source venv/bin/activate && export $(cat .env | xargs)

# AI 模式验证
python main.py --base-url $PHONE_AGENT_BASE_URL \
    --model $PHONE_AGENT_MODEL \
    "打开微信，对文件传输助手发送消息：部署成功"

# 工作流模式验证（无需模型）
python run_workflow.py workflows/example_album.yaml
```

**预期结果**：
- AI 模式：手机自动打开微信，搜索「文件传输助手」，发送消息「部署成功」
- 工作流模式：按照 YAML 定义的步骤自动执行

---

## 使用方法

### AI 模式

```bash
# 交互模式
python main.py --base-url <模型API地址> --model <模型名称>

# 执行指定任务
python main.py --base-url <模型API地址> "打开美团搜索附近的火锅店"

# 使用 API Key 认证
python main.py --apikey sk-xxxxx

# 列出支持的应用
python main.py --list-apps

# 指定设备
python main.py --device-id 192.168.1.100:5555 --base-url <模型API地址> "打开抖音刷视频"
```

### Python API

```python
from phone_agent import PhoneAgent
from phone_agent.model import ModelConfig

model_config = ModelConfig(
    base_url="<模型API地址>",
    model_name="<模型名称>",
)

agent = PhoneAgent(model_config=model_config)
result = agent.run("打开淘宝搜索无线耳机")
print(result)
```

## 工作流引擎

工作流通过 YAML 文件定义操作序列，支持三种步骤类型：

- **固定步骤**：指定 action 和坐标/参数，直接执行
- **AI 步骤**：发送 prompt 让 VLM 模型理解界面并操作
- **混合步骤**：两种步骤在同一个工作流中交替使用

### YAML 示例

```yaml
name: 示例工作流
description: 固定步骤与AI步骤混合
device_id: auto

steps:
  # 固定步骤：打开应用
  - name: 打开小红书
    action: Launch
    app: 小红书

  - name: 等待应用加载
    action: Wait
    duration: 3

  # AI 步骤：让模型理解界面并操作
  - name: AI搜索美食攻略
    ai: true
    prompt: 点击搜索框，搜索"美食攻略"
    max_retries: 3

  # 固定步骤：截图保存
  - name: 截屏保存
    action: AdbCommand
    commands:
      - shell screencap -p /sdcard/result.png
      - pull /sdcard/result.png ./output/

  # 返回桌面
  - name: 返回桌面
    action: Home
```

### 工作流变量

支持通过 `--var` 参数传入变量，在 YAML 中用 `{{变量名}}` 引用：

```bash
python run_workflow.py workflows/wechat_send_message.yaml \
    --var contact="张三" \
    --var message="你好"
```

### 支持的 Action

| 操作          | 描述              |
|-------------|-----------------|
| `Tap`       | 点击指定坐标          |
| `Swipe`     | 滑动屏幕            |
| `Type`      | 输入文本            |
| `Back`      | 返回上一页           |
| `Home`      | 返回桌面            |
| `Launch`    | 启动应用            |
| `Wait`      | 等待指定秒数          |
| `LongPress` | 长按              |
| `AdbCommand`| 执行自定义 ADB 命令    |
| `Assert`    | 断言（检查当前页面元素状态） |

## 页面检测脚本

`detection/` 目录下存放各 APP 的截图检测脚本，用于批量遍历页面并检测：
- **像素黑屏检测**：判断截图是否为黑屏（FLAG_SECURE 页面）
- **AI 可识别性检测**：发送截图给 VLM 模型，判断 AI 是否能识别页面内容

检测结果保存到 `detection/{app_name}/` 目录，包含截图、日志和汇总报告。

## 坐标工具

`utils/coords.py` 提供坐标转换和模拟人手点击的工具：

```python
from utils.coords import human_tap, relative_to_absolute

# 相对坐标转绝对坐标
abs_coords = relative_to_absolute([500, 300], screen_width=1080, screen_height=2400)

# 模拟人手点击（加入方向偏差和高斯噪声）
human_coords = human_tap([500, 300], screen_width=1080, screen_height=2400)
```

**坐标系统**：框架内部统一使用相对坐标（0-1000），不依赖屏幕分辨率。转换公式：`absolute = relative / 1000 * screen_dimension`。

## 远程调试

支持通过 WiFi 连接设备，无需 USB 线：

```bash
# 手机端：设置 → 开发者选项 → 开启无线调试
# 电脑端连接
adb connect 192.168.1.100:5555

# 验证
adb devices
```

## 环境变量

| 变量                        | 描述               | 默认值                        |
|---------------------------|------------------|----------------------------|
| `PHONE_AGENT_BASE_URL`    | 模型 API 地址        | `http://localhost:8000/v1` |
| `PHONE_AGENT_MODEL`       | 模型名称             | (无)                        |
| `PHONE_AGENT_API_KEY`     | API Key          | `EMPTY`                    |
| `PHONE_AGENT_MAX_STEPS`   | 每个任务最大步数         | `100`                      |
| `PHONE_AGENT_DEVICE_ID`   | ADB 设备 ID        | (自动检测)                     |
| `PHONE_AGENT_LANG`        | 语言 (`cn`/`en`)   | `cn`                       |

运行脚本前加载环境变量：

```bash
source venv/bin/activate && export $(cat .env | xargs)
```

## 二次开发

### 开发环境

```bash
pip install -e ".[dev]"
```

### 运行测试

```bash
pytest tests/
```

## 常见问题

### 设备未找到

```bash
adb kill-server && adb start-server && adb devices
```

检查：USB 调试是否开启、数据线是否支持数据传输、手机授权弹窗是否点击允许。

### 能打开应用但无法点击

在 `设置 → 开发者选项` 中同时启用 USB 调试和 USB 调试（安全设置）。

### 文本输入不工作

确保已安装并启用 ADB Keyboard（`设置 → 系统 → 语言和输入法 → 虚拟键盘`）。

### 截图返回黑屏

应用正在显示敏感页面（支付、密码、银行类应用），属正常现象。

### Windows 编码异常

运行命令前加 `PYTHONIOENCODING=utf-8`。
