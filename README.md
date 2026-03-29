# 矿卡仿真系统

一个用于模拟露天矿山矿卡运输作业的实时仿真系统。该系统可以模拟矿卡在矿山中的自动调度、路径规划、站点装卸料等完整运输流程。

## 功能特性

- **实时仿真可视化**：基于 HTML5 Canvas 的实时渲染，显示矿卡、站点、道路网络
- **智能调度系统**：自动将空闲矿卡分配到装载站，完成后自动运往卸料站
- **道路网络与路径规划**：支持自定义道路节点，使用 A* 算法进行路径规划
- **多方案管理**：支持在数据库中保存多个配置方案，方便切换测试
- **仿真控制**：开始、暂停、重置、速度调节（0.5x - 5x）
- **拖拽式编辑**：在编辑模式下可拖拽添加装载站、卸载站、道路节点
- **详细状态监控**：可查看每辆矿卡的实时状态、位置、载重、路径信息

## 技术栈

- **后端**：Python 3.10+ / Flask / Flask-SocketIO / eventlet
- **前端**：HTML5 / CSS3 / JavaScript (原生 Canvas)
- **数据库**：SQLite

## 项目结构

```
truck_simulator/
├── backend/
│   ├── app.py              # Flask 应用入口
│   ├── database.py         # 数据库操作
│   ├── simulation/
│   │   ├── engine.py       # 仿真引擎核心
│   │   ├── truck.py        # 矿卡模型
│   │   ├── station.py      # 站点模型（装载站/卸料站）
│   │   ├── road.py         # 道路网络
│   │   └── scheduler.py    # 调度器
│   └── api/
│       └── routes.py       # API 路由
├── frontend/
│   ├── index.html          # 主页面
│   ├── css/style.css       # 样式
│   └── js/
│       ├── main.js        # 主逻辑
│       ├── canvas.js      # Canvas 渲染
│       ├── api.js         # API 调用
│       └── config-panel.js # 配置面板
└── requirements.txt        # Python 依赖
```

## 安装方法

### 1. 克隆项目

```bash
git clone <repository-url>
cd truck_simulator
```

### 2. 创建虚拟环境（推荐）

```bash
python -m venv venv
source venv/bin/activate  # Linux/Mac
# 或 venv\Scripts\activate  # Windows
```

### 3. 安装依赖

```bash
pip install -r requirements.txt
```

## 启动方法

```bash
python backend/app.py
```

然后在浏览器中打开 http://localhost:5001

## 操作方法

### 仿真控制

- **开始**：点击「开始」按钮启动仿真，系统会自动为空闲矿卡分配任务
- **暂停**：点击「暂停」按钮暂停仿真，所有矿卡保持当前状态
- **结束**：点击「结束」按钮停止分配新任务，矿卡完成当前运输后返回停车场
- **重置**：点击「重置」按钮重置仿真，回到初始状态
- **速度调节**：拖动速度滑块调整仿真速度（0.5x - 5x）

### 切换视图

- **仿真视图**：默认视图，显示矿卡和站点的实时运动
- **矿卡详情**：查看所有矿卡的详细状态信息
- **配置管理**：管理系统中的配置方案

### 配置管理

1. 点击「配置管理」标签进入配置页面
2. 在方案列表中选择现有方案或创建新方案
3. 可配置内容：
   - 车辆参数（数量、最大速度、加速度、载重等）
   - 停车场位置
   - 装载站和卸载站的位置、服务速率、队列限制
   - 道路网络节点和边

### 编辑模式

1. 点击「编辑模式」按钮进入编辑状态
2. 从工具栏拖拽站点类型到画布上添加：
   - 装载站：矿卡在此装载物料
   - 卸载站：矿卡在此卸载物料
   - 道路节点：用于构建道路网络
3. 拖拽道路节点可自动生成路径

## API 接口

系统提供以下 RESTful API：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/state` | 获取仿真当前状态 |
| GET | `/api/stats` | 获取统计信息 |
| POST | `/api/start` | 开始仿真 |
| POST | `/api/pause` | 暂停仿真 |
| POST | `/api/reset` | 重置仿真 |
| POST | `/api/speed` | 设置仿真速度 |
| GET | `/api/config/schemes` | 获取所有配置方案 |
| POST | `/api/config/schemes` | 创建新方案 |
| PUT | `/api/config/schemes/<id>` | 更新方案 |
| DELETE | `/api/config/schemes/<id>` | 删除方案 |

WebSocket 事件：
- `state`：实时推送仿真状态（30 FPS）

## 许可证

MIT License
