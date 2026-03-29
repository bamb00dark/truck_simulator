// 主逻辑模块

class TruckSimulatorApp {
    constructor() {
        this.canvas = new SimulationCanvas('simulation-canvas');
        this.state = null;
        this.isPaused = false;
        this.editMode = false;
        this.skipNextStateUpdate = false;  // 跳过下一次状态更新（用于拖拽后保留本地状态）
    }

    async init() {
        // 连接服务器
        await api.connect();

        // 监听状态更新
        api.on('state', (state) => {
            // 如果刚保存了排序，跳过这次状态更新以保留本地状态
            if (this.skipNextStateUpdate) {
                this.skipNextStateUpdate = false;
                // 只更新 queue_length 等动态数据，不更新 display_order
                if (this.state && this.state.loading_stations && state.loading_stations) {
                    state.loading_stations.forEach(serverStation => {
                        const localStation = this.state.loading_stations.find(s => s.id === serverStation.id);
                        if (localStation) {
                            serverStation.display_order = localStation.display_order;
                        }
                    });
                }
                if (this.state && this.state.unloading_stations && state.unloading_stations) {
                    state.unloading_stations.forEach(serverStation => {
                        const localStation = this.state.unloading_stations.find(s => s.id === serverStation.id);
                        if (localStation) {
                            serverStation.display_order = localStation.display_order;
                        }
                    });
                }
            }

            // 始终保留本地的 display_order
            if (this.state && this.state.loading_stations && state.loading_stations) {
                state.loading_stations.forEach(serverStation => {
                    const localStation = this.state.loading_stations.find(s => s.id === serverStation.id);
                    if (localStation && localStation.display_order !== undefined) {
                        serverStation.display_order = localStation.display_order;
                    }
                });
            }
            if (this.state && this.state.unloading_stations && state.unloading_stations) {
                state.unloading_stations.forEach(serverStation => {
                    const localStation = this.state.unloading_stations.find(s => s.id === serverStation.id);
                    if (localStation && localStation.display_order !== undefined) {
                        serverStation.display_order = localStation.display_order;
                    }
                });
            }

            // 在编辑模式下，不完全覆盖本地状态（因为本地可能有很多编辑操作）
            // 只更新非道路网络的数据（矿卡、站点队列等），但站点名称需要更新
            if (this.editMode && this.state) {
                // 只更新矿卡位置和运行状态，不更新站点和停车场位置（避免覆盖本地编辑）
                this.state.trucks = state.trucks;
                this.state.running = state.running;
                // 更新站点名称（因为编辑站点后名称会变化）
                // 不更新 x, y，避免覆盖本地拖动后的坐标
                if (state.loading_stations) {
                    state.loading_stations.forEach(s => {
                        const local = this.state.loading_stations?.find(ls => ls.id === s.id);
                        if (local) {
                            local.name = s.name;
                            local.display_order = s.display_order;
                            local.queue_length = s.queue_length;
                        } else {
                            // 新增的站点也要添加
                            this.state.loading_stations.push(s);
                        }
                    });
                }
                if (state.unloading_stations) {
                    state.unloading_stations.forEach(s => {
                        const local = this.state.unloading_stations?.find(us => us.id === s.id);
                        if (local) {
                            local.name = s.name;
                            local.display_order = s.display_order;
                            local.queue_length = s.queue_length;
                        } else {
                            // 新增的站点也要添加
                            this.state.unloading_stations.push(s);
                        }
                    });
                }
            } else {
                this.state = state;
            }
            this.update();
        });

        // 绑定按钮事件
        this.bindEvents();

        // 绑定站点点击事件
        this.canvas.onStationClick((station) => {
            this.onStationClick(station);
        });

        // 初始化点击事件
        this.canvas.initClickEvents();

        // 初始化拖拽事件
        this.canvas.initDragEvents();

        // 设置拖拽回调
        this.canvas.setDragCallbacks(
            (type, x, y) => this.onDropStation(type, x, y),
            (station, dx, dy) => this.onMoveStation(station, dx, dy),
            (station) => this.onDeleteStation(station),
            (type, x, y) => this.onDropRoadNode(type, x, y)
        );

        console.log('矿卡仿真系统已启动');
    }

    // 拖拽放置创建站点
    async onDropStation(type, x, y) {
        if (!configPanel || !configPanel.currentScheme) {
            alert('请先在配置管理中选择一个配置方案');
            return;
        }

        const endpoint = type === 'loading'
            ? `/api/schemes/${configPanel.currentScheme}/stations/loading`
            : `/api/schemes/${configPanel.currentScheme}/stations/unloading`;

        const newStation = {
            name: type === 'loading' ? '装载站' : '卸载站',
            x: Math.round(x),
            y: Math.round(y),
            service_rate: 1.0,
            queue_limit: 5
        };

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(newStation)
            });
            const dbStation = await response.json();

            // 立即更新本地状态并渲染
            if (!this.state) {
                this.state = {
                    loading_stations: [],
                    unloading_stations: [],
                    road_nodes: {},
                    road_edges: []
                };
            }
            if (!this.state.loading_stations) this.state.loading_stations = [];
            if (!this.state.unloading_stations) this.state.unloading_stations = [];
            if (!this.state.road_nodes) this.state.road_nodes = {};
            if (!this.state.road_edges) this.state.road_edges = [];

            const stations = type === 'loading'
                ? this.state.loading_stations
                : this.state.unloading_stations;
            stations.push({
                id: dbStation.id,
                name: dbStation.name,
                x: dbStation.x,
                y: dbStation.y,
                service_rate: dbStation.service_rate,
                queue_limit: dbStation.queue_limit,
                is_loading: type === 'loading'
            });
            this.canvas.render(this.state);

            // 重新加载配置并刷新仿真（异步，不阻塞渲染）
            this.reloadConfig();
        } catch (error) {
            console.error('添加站点失败:', error);
        }
    }

    // 拖拽移动站点
    async onMoveStation(station, dx, dy) {
        if (!configPanel || !configPanel.currentScheme) return;

        const type = station.is_loading ? 'loading' : 'unloading';
        const endpoint = type === 'loading'
            ? `/api/schemes/${configPanel.currentScheme}/stations/loading`
            : `/api/schemes/${configPanel.currentScheme}/stations/unloading`;

        // 找到对应的数据库站点
        const stations = type === 'loading'
            ? configPanel.configData?.loading_stations || []
            : configPanel.configData?.unloading_stations || [];

        const dbStation = stations.find(s => s.station_id === station.id || s.id === station.id);
        if (!dbStation) return;

        // 计算新位置
        const newX = Math.round(station.x + dx);
        const newY = Math.round(station.y + dy);

        // 更新站点位置（实时）
        try {
            await fetch(`${endpoint}/${dbStation.id}`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    name: station.name,
                    x: newX,
                    y: newY,
                    service_rate: station.service_rate,
                    queue_limit: station.queue_limit
                })
            });
        } catch (error) {
            console.error('移动站点失败:', error);
        }
    }

    // 右键删除站点
    async onDeleteStation(station) {
        if (!configPanel || !configPanel.currentScheme) {
            alert('请先在配置管理中选择一个配置方案');
            return;
        }

        if (!confirm(`确定要删除站点 "${station.name}" 吗？`)) return;

        const type = station.is_loading ? 'loading' : 'unloading';
        const endpoint = type === 'loading'
            ? `/api/schemes/${configPanel.currentScheme}/stations/loading`
            : `/api/schemes/${configPanel.currentScheme}/stations/unloading`;

        // 找到对应的数据库站点
        const stations = type === 'loading'
            ? configPanel.configData?.loading_stations || []
            : configPanel.configData?.unloading_stations || [];

        const dbStation = stations.find(s => s.station_id === station.id || s.id === station.id);
        if (!dbStation) return;

        try {
            await fetch(`${endpoint}/${dbStation.id}`, {method: 'DELETE'});

            // 立即从本地状态移除并渲染
            const localStations = type === 'loading'
                ? this.state.loading_stations
                : this.state.unloading_stations;
            const idx = localStations.findIndex(s => s.id === station.id || s.station_id === station.id);
            if (idx !== -1) {
                localStations.splice(idx, 1);
                this.canvas.render(this.state);
            }

            // 重新加载配置并刷新仿真（异步）
            this.reloadConfig();
        } catch (error) {
            console.error('删除站点失败:', error);
        }
    }

    // 重新加载配置到仿真引擎
    async reloadConfig() {
        if (!configPanel || !configPanel.currentScheme) return;

        try {
            await fetch(`/api/schemes/${configPanel.currentScheme}/load`, {method: 'POST'});
            configPanel.selectScheme(configPanel.currentScheme);
        } catch (error) {
            console.error('重新加载配置失败:', error);
        }
    }

    // 切换编辑模式
    async toggleEditMode() {
        // 如果是退出编辑模式，检查是否有修改需要保存
        if (this.editMode) {
            const hasEdits = this.checkHasEdits();
            if (hasEdits) {
                const save = confirm('是否保存当前修改？\n点击"确定"保存修改，点击"取消"放弃修改。');
                if (save) {
                    // 等待保存完成后再继续退出编辑模式
                    await this.saveAllEdits();
                }
            }
        }

        this.editMode = !this.editMode;
        const btn = document.getElementById('btn-edit-mode');
        const toolbar = document.querySelector('.simulation-toolbar');

        if (this.editMode) {
            btn.textContent = '退出编辑';
            btn.classList.add('active');
            toolbar.classList.add('edit-mode');
        } else {
            btn.textContent = '编辑模式';
            btn.classList.remove('active');
            toolbar.classList.remove('edit-mode');
        }

        // 设置编辑模式回调
        this.canvas.setEditMode(this.editMode);
        this.canvas.setEditModeCallbacks(
            (station, dx, dy) => this.onMoveStationEditMode(station, dx, dy),
            (nodeId, dx, dy) => this.onMoveRoadNode(nodeId, dx, dy),
            (dx, dy) => this.onMoveParking(dx, dy),
            (x, y) => this.onAddRoadNode(x, y),
            (nodeId) => this.onDeleteRoadNode(nodeId),
            (nodeFrom, nodeTo) => this.onAddRoadEdge(nodeFrom, nodeTo),
            (edge) => this.onDeleteRoadEdge(edge),
            (station) => this.onEditStationInEditMode(station)
        );

        // 编辑模式下禁用站点点击弹窗（使用选中机制+双击弹窗）
        this.canvas.setStationClickEnabled(!this.editMode);
    }

    // 检查是否有未保存的修改
    checkHasEdits() {
        // 简单检查：如果有道路节点或道路边，认为有修改
        if (!this.state) return false;
        const nodeCount = Object.keys(this.state.road_nodes || {}).length;
        const edgeCount = (this.state.road_edges || []).length;
        // 简单判断：有额外节点或边说明有修改
        // 这里可以更精确地记录修改，但目前够用
        return nodeCount > 0 || edgeCount > 0;
    }

    // 批量保存所有修改到数据库
    async saveAllEdits() {
        if (!this.state || !configPanel || !configPanel.currentScheme) {
            alert('请先在配置管理中选择一个配置方案');
            return;
        }

        const schemeId = configPanel.currentScheme;
        const data = {
            road_nodes: this.state.road_nodes || {},
            road_edges: this.state.road_edges || [],
            loading_stations: this.state.loading_stations || [],
            unloading_stations: this.state.unloading_stations || [],
            parking: this.state.parking || { x: 600, y: 760 }
        };

        try {
            const response = await fetch(`/api/schemes/${schemeId}/batch-update`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            });
            const result = await response.json();
            if (result.success) {
                console.log('保存成功');

                // 重新加载配置到仿真引擎
                await fetch(`/api/schemes/${schemeId}/load`, { method: 'POST' });
            } else {
                alert('保存失败');
            }
        } catch (error) {
            console.error('保存失败:', error);
            alert('保存失败: ' + error.message);
        }
    }

    // 在仿真视图显示站点编辑弹窗
    showEditModalInSimulation(station) {
        if (!configPanel || !configPanel.currentScheme) return;

        // 设置站点类型
        const type = station.is_loading ? 'loading' : 'unloading';
        configPanel.currentStationType = type;

        // 找到对应的数据库站点
        const stations = type === 'loading'
            ? configPanel.configData?.loading_stations || []
            : configPanel.configData?.unloading_stations || [];

        const dbStation = stations.find(s => s.station_id === station.id || s.id === station.id);
        if (!dbStation) return;

        // 填充弹窗数据
        document.getElementById('station-db-id').value = dbStation.id;
        document.getElementById('station-type').value = type;
        document.getElementById('station-name').value = dbStation.name;
        document.getElementById('station-x').value = Math.round(station.x);
        document.getElementById('station-y').value = Math.round(station.y);
        document.getElementById('station-service-rate').value = dbStation.service_rate;
        document.getElementById('station-queue-limit').value = dbStation.queue_limit;

        // 移动弹窗到仿真视图区域
        const modal = document.getElementById('station-modal');
        const modalContent = document.getElementById('modal-draggable');
        const canvasContainer = document.querySelector('.canvas-container');

        // 计算仿真视图的位置
        const containerRect = canvasContainer.getBoundingClientRect();
        modalContent.style.position = 'absolute';
        modalContent.style.left = (containerRect.left + 50) + 'px';
        modalContent.style.top = (containerRect.top + 50) + 'px';
        modalContent.style.transform = 'none';
        modalContent.style.zIndex = '1000';

        // 显示弹窗
        modal.style.display = 'block';
    }

    // 编辑模式下移动站点
    onMoveStationEditMode(station, dx, dy) {
        console.log('[Main] onMoveStationEditMode called, station:', station, 'dx:', dx, 'dy:', dy);
        if (!this.state) {
            console.log('[Main] this.state is null, returning');
            return;
        }

        // 找到原始站点（因为 station 是 hitTestStation 返回的拷贝，需要找到 state 中的原始引用）
        const stations = station.type === 'loading'
            ? this.state.loading_stations
            : this.state.unloading_stations;

        const originalStation = stations.find(s => s.id === station.id);
        if (originalStation) {
            originalStation.x += dx;
            originalStation.y += dy;
            console.log('[Main] original station new position:', originalStation.x, originalStation.y);
        } else {
            console.log('[Main] original station not found');
            return;
        }

        // 移动道路边的站点端点跟随站点移动
        const index = stations.findIndex(s => s.id === station.id);
        const nodeId = station.type === 'loading' ? -(index + 1) : -(100 + index + 1);

        // 确保 road_nodes 中存在站点节点，并更新其坐标
        if (!this.state.road_nodes) {
            this.state.road_nodes = {};
        }
        this.state.road_nodes[nodeId] = {
            x: originalStation.x,
            y: originalStation.y
        };

        // 不再保存到数据库（数据库被仿真循环锁定，导致500错误）
        // 只更新本地状态，在拖动过程中会实时渲染

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 编辑模式双击站点弹出编辑弹窗
    onEditStationInEditMode(station) {
        console.log('[Main] onEditStationInEditMode called, station:', station);
        if (!this.state || !configPanel || !configPanel.currentScheme) return;

        // 直接使用 station.type 判断站点类型（在 hitTestStation 中设置的）
        const type = station.type || 'loading';

        // 关键：先设置 currentStationType，确保 editStation 使用正确的站点数组
        configPanel.currentStationType = type;

        // 找到对应的数据库站点
        const stations = type === 'loading'
            ? configPanel.configData?.loading_stations || []
            : configPanel.configData?.unloading_stations || [];

        const dbStation = stations.find(s => s.id === station.id || s.station_id === station.id);
        if (dbStation) {
            // 显示编辑弹窗（在当前视图，不切换标签页）
            configPanel.editStation(dbStation.id);
        }
    }

    // 移动道路节点
    onMoveRoadNode(nodeId, dx, dy) {
        console.log('[Main] onMoveRoadNode called, nodeId:', nodeId, 'dx:', dx, 'dy:', dy);
        if (!this.state) {
            console.error('state is null');
            return;
        }

        // 更新本地状态（不需要 configPanel）
        console.log('Updating road node position, current pos:', this.state.road_nodes[nodeId]);
        if (this.state.road_nodes && this.state.road_nodes[nodeId]) {
            this.state.road_nodes[nodeId].x += dx;
            this.state.road_nodes[nodeId].y += dy;
            console.log('New pos:', this.state.road_nodes[nodeId]);
        } else {
            console.error('Road node not found in state:', nodeId);
        }

        // 不再保存到数据库（数据库被仿真循环锁定，导致500错误）
        // 只更新本地状态，在拖动过程中会实时渲染

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 移动停车场
    onMoveParking(dx, dy) {
        console.log('[Main] onMoveParking called, dx:', dx, 'dy:', dy);
        if (!this.state) {
            console.log('[Main] this.state is null, returning');
            return;
        }

        // 更新本地状态
        if (this.state.parking) {
            this.state.parking.x += dx;
            this.state.parking.y += dy;
            console.log('[Main] parking new position:', this.state.parking.x, this.state.parking.y);
        }

        // 移动道路边的停车场端点跟随停车场移动
        const parkingNodeId = -999;
        if (!this.state.road_nodes) {
            this.state.road_nodes = {};
        }
        this.state.road_nodes[parkingNodeId] = {
            x: this.state.parking.x,
            y: this.state.parking.y
        };

        // 不再保存到数据库（数据库被仿真循环锁定，导致500错误）
        // 只更新本地状态，在拖动过程中会实时渲染

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 添加道路节点（只更新本地状态）
    onAddRoadNode(x, y) {
        if (!this.state) return;

        // 生成新节点ID（取当前最大ID+1）
        const nodes = this.state.road_nodes || {};
        let maxId = 0;
        Object.keys(nodes).forEach(id => {
            const n = parseInt(id);
            if (n > maxId && n >= 0) maxId = n;
        });
        const newId = maxId + 1;

        // 更新本地状态
        this.state.road_nodes[newId] = { x, y };

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 拖拽放置创建道路节点
    onDropRoadNode(type, x, y) {
        if (!this.state) return;

        // 生成新节点ID（取当前最大ID+1）
        const nodes = this.state.road_nodes || {};
        let maxId = 0;
        Object.keys(nodes).forEach(id => {
            const n = parseInt(id);
            if (n > maxId && n >= 0) maxId = n;
        });
        const newId = maxId + 1;

        // 更新本地状态
        this.state.road_nodes[newId] = { x: Math.round(x), y: Math.round(y) };

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 删除道路节点（只更新本地状态）
    onDeleteRoadNode(nodeId) {
        // 检查是否为站点节点（负数ID），不允许删除
        if (nodeId < 0) {
            alert('站点节点不允许删除');
            return;
        }

        if (!this.state) return;

        const confirmed = confirm(`确定要删除道路节点 ${nodeId} 吗？`);
        if (!confirmed) return;

        // 更新本地状态
        if (this.state.road_nodes && this.state.road_nodes[nodeId]) {
            delete this.state.road_nodes[nodeId];
        }

        // 清除相关的边
        if (this.state.road_edges) {
            this.state.road_edges = this.state.road_edges.filter(([a, b]) => parseInt(a) !== nodeId && parseInt(b) !== nodeId);
        }

        // 强制重新渲染
        this.canvas.render(this.state);
    }

    // 添加道路边（只更新本地状态）
    onAddRoadEdge(nodeFrom, nodeTo) {
        if (!this.state) return;

        // 更新本地状态
        if (this.state.road_edges) {
            this.state.road_edges.push([nodeFrom, nodeTo]);
        }

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 删除道路边（只更新本地状态）
    onDeleteRoadEdge(edge) {
        if (!this.state) return;

        // 更新本地状态
        if (this.state.road_edges) {
            this.state.road_edges = this.state.road_edges.filter(
                ([a, b]) => !(a === edge[0] && b === edge[1]) && !(a === edge[1] && b === edge[0])
            );
        }

        // 触发重新渲染
        this.canvas.render(this.state);
    }

    // 更新站点并同步道路节点
    async updateStationAndRoadNode(station) {
        if (!configPanel || !configPanel.currentScheme || !this.state) return;

        const type = station.is_loading ? 'loading' : 'unloading';
        const endpoint = type === 'loading'
            ? `/api/schemes/${configPanel.currentScheme}/stations/loading`
            : `/api/schemes/${configPanel.currentScheme}/stations/unloading`;

        // 找到对应的数据库站点
        const stations = type === 'loading'
            ? configPanel.configData?.loading_stations || []
            : configPanel.configData?.unloading_stations || [];

        const dbStation = stations.find(s => s.station_id === station.id || s.id === station.id);
        if (!dbStation) return;

        try {
            // 更新站点位置
            await fetch(`${endpoint}/${dbStation.id}`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ x: station.x, y: station.y })
            });

            // 查找最近的道路节点并同步更新
            const nodes = this.state.road_nodes ? Object.entries(this.state.road_nodes) : [];
            let closestNode = null;
            let minDist = Infinity;

            for (const [nodeId, node] of nodes) {
                const dist = Math.sqrt(Math.pow(node.x - station.x, 2) + Math.pow(node.y - station.y, 2));
                if (dist < minDist) {
                    minDist = dist;
                    closestNode = { id: parseInt(nodeId), ...node };
                }
            }

            if (closestNode) {
                closestNode.x = station.x;
                closestNode.y = station.y;

                // 更新道路网络
                const roadNetwork = this.state.road_edges || [];
                const allNodes = nodes.map(([id, n]) => ({ id: parseInt(id), ...n }));
                // 更新对应节点
                const updatedNodes = allNodes.map(n => n.id === closestNode.id ? closestNode : n);

                await fetch(`/api/schemes/${configPanel.currentScheme}/road-network`, {
                    method: 'PUT',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ nodes: updatedNodes, edges: roadNetwork })
                });
            }
        } catch (error) {
            console.error('更新站点和道路节点失败:', error);
        }
    }

    onStationClick(station) {
        // 非编辑模式下，点击站点不触发任何编辑逻辑
        if (!this.editMode) {
            return;
        }

        // 编辑模式下，显示弹窗在仿真视图，不切换标签页
        if (this.editMode) {
            this.showEditModalInSimulation(station);
            return;
        }
    }

    bindEvents() {
        // 开始按钮
        document.getElementById('btn-start').addEventListener('click', () => {
            api.start();
            document.getElementById('btn-start').style.display = 'none';
            document.getElementById('btn-pause').style.display = 'inline-block';
        });

        // 暂停按钮
        const pauseBtn = document.getElementById('btn-pause');
        pauseBtn.addEventListener('click', () => {
            if (this.isPaused) {
                api.resume();
                pauseBtn.textContent = '暂停';
                this.isPaused = false;
            } else {
                api.pause();
                pauseBtn.textContent = '继续';
                this.isPaused = true;
            }
        });

        // 结束按钮
        document.getElementById('btn-stop').addEventListener('click', () => {
            api.stop();
            // 结束模式：矿卡完成当前任务后返回停车场，之后无法再开始
            // 切换按钮状态，让用户知道需要重置
            document.getElementById('btn-start').style.display = 'inline-block';
            document.getElementById('btn-pause').style.display = 'none';
            document.getElementById('btn-pause').textContent = '暂停';
        });

        // 重置按钮
        document.getElementById('btn-reset').addEventListener('click', () => {
            api.reset();
            api.setSpeed(1);  // 重置速度到1.0
            this.isPaused = false;
            document.getElementById('btn-start').style.display = 'inline-block';
            document.getElementById('btn-pause').style.display = 'none';
            document.getElementById('btn-pause').textContent = '暂停';
            // 重置速度显示
            document.getElementById('speed-slider').value = 1;
            document.getElementById('speed-value').textContent = '1.0x';
        });

        // 速度滑块
        const speedSlider = document.getElementById('speed-slider');
        const speedValue = document.getElementById('speed-value');
        speedSlider.addEventListener('input', (e) => {
            const speed = parseFloat(e.target.value);
            speedValue.textContent = speed.toFixed(1) + 'x';
            api.setSpeed(speed);
        });

        // 编辑模式按钮
        document.getElementById('btn-edit-mode').addEventListener('click', () => {
            this.toggleEditMode();
        });

        // 标签页切换
        document.getElementById('tab-simulation').addEventListener('click', () => {
            document.getElementById('tab-simulation').classList.add('active');
            document.getElementById('tab-truck-detail').classList.remove('active');
            document.getElementById('tab-config').classList.remove('active');
            document.getElementById('simulation-view').style.display = 'block';
            document.getElementById('truck-detail-view').style.display = 'none';
            document.getElementById('config-view').style.display = 'none';
        });

        document.getElementById('tab-truck-detail').addEventListener('click', () => {
            document.getElementById('tab-truck-detail').classList.add('active');
            document.getElementById('tab-simulation').classList.remove('active');
            document.getElementById('tab-config').classList.remove('active');
            document.getElementById('simulation-view').style.display = 'none';
            document.getElementById('truck-detail-view').style.display = 'block';
            document.getElementById('config-view').style.display = 'none';
            this.updateTruckDetail();
        });
    }

    update() {
        if (!this.state) return;

        // 检查结束模式：所有矿卡都返回停车场后，恢复开始按钮
        if (this.state.stop_mode) {
            const allReturned = this.state.trucks.every(t => {
                // 状态为 IDLE 且距离停车场足够近
                return t.state === 'IDLE' || t.state === 0;
            });
            if (allReturned && this.state.trucks.length > 0) {
                document.getElementById('btn-start').style.display = 'inline-block';
                document.getElementById('btn-pause').style.display = 'none';
            }
        }

        // 渲染 Canvas
        this.canvas.render(this.state);
        this.canvas.setCurrentState(this.state);

        // 更新统计面板
        this.updateStats();

        // 更新装载站队列
        this.updateLoadingQueues();

        // 更新卸载站队列
        this.updateUnloadingQueues();

        // 更新矿卡详情（如果当前显示的是详情页）
        if (document.getElementById('truck-detail-view').style.display !== 'none') {
            this.updateTruckDetail();
        }
    }

    updateStats() {
        const trucks = this.state.trucks || [];
        const loadingStations = this.state.loading_stations || [];

        let totalDistance = 0;
        let totalTrips = 0;
        let totalSpeed = 0;

        trucks.forEach(t => {
            totalDistance += t.total_distance || 0;
            totalTrips += t.total_trips || 0;
            totalSpeed += t.speed || 0;
        });

        const avgSpeed = trucks.length > 0 ? totalSpeed / trucks.length : 0;

        document.getElementById('stat-total-trucks').textContent = trucks.length;
        document.getElementById('stat-total-distance').textContent = Math.round(totalDistance);
        document.getElementById('stat-total-trips').textContent = totalTrips;
        document.getElementById('stat-avg-speed').textContent = avgSpeed.toFixed(1);
    }

    updateLoadingQueues(forceRebuild = false) {
        const container = document.getElementById('loading-queues');
        const loadingStations = this.state.loading_stations || [];

        // 如果 DOM 中已有元素且 display_order 没有变化，保持 DOM 顺序（但更新 queue_length）
        if (!forceRebuild) {
            const existingItems = container.querySelectorAll('.queue-item');
            if (existingItems.length > 0 && loadingStations.length === existingItems.length) {
                // 检查是否需要更新
                const currentOrder = [...existingItems].map(el => parseInt(el.dataset.stationId));
                const expectedOrder = [...loadingStations]
                    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
                    .map(s => s.id);

                // 如果顺序一致，不需要重建 DOM
                if (currentOrder.every((id, idx) => id === expectedOrder[idx])) {
                    // 更新 queue_length 显示
                    existingItems.forEach(item => {
                        const stationId = parseInt(item.dataset.stationId);
                        const station = loadingStations.find(s => s.id === stationId);
                        if (station) {
                            const lengthEl = item.querySelector('.length');
                            if (lengthEl) lengthEl.textContent = station.queue_length;
                        }
                    });
                    return;
                }
            }
        }

        // 强制重建或顺序不一致，按 display_order 排序
        const sortedStations = [...loadingStations].sort((a, b) => {
            return (a.display_order || 0) - (b.display_order || 0);
        });

        // 清除现有内容
        container.innerHTML = '';

        // 创建文档片段一次性添加所有元素
        const fragment = document.createDocumentFragment();
        sortedStations.forEach(station => {
            const div = document.createElement('div');
            div.className = 'queue-item';
            div.draggable = true;
            div.dataset.stationId = station.id;
            div.dataset.stationType = 'loading';
            div.innerHTML = `<span class="drag-handle">☰</span><span class="name">${station.name}</span><span class="length">${station.queue_length}</span>`;
            fragment.appendChild(div);
        });
        container.appendChild(fragment);

        this.initQueueDragEvents(container);
    }

    updateUnloadingQueues(forceRebuild = false) {
        const container = document.getElementById('unloading-queues');
        const unloadingStations = this.state.unloading_stations || [];

        // 如果 DOM 中已有元素且 display_order 没有变化，保持 DOM 顺序（但更新 queue_length）
        if (!forceRebuild) {
            const existingItems = container.querySelectorAll('.queue-item');
            if (existingItems.length > 0 && unloadingStations.length === existingItems.length) {
                // 检查是否需要更新
                const currentOrder = [...existingItems].map(el => parseInt(el.dataset.stationId));
                const expectedOrder = [...unloadingStations]
                    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
                    .map(s => s.id);

                // 如果顺序一致，不需要重建 DOM
                if (currentOrder.every((id, idx) => id === expectedOrder[idx])) {
                    // 更新 queue_length 显示
                    existingItems.forEach(item => {
                        const stationId = parseInt(item.dataset.stationId);
                        const station = unloadingStations.find(s => s.id === stationId);
                        if (station) {
                            const lengthEl = item.querySelector('.length');
                            if (lengthEl) lengthEl.textContent = station.queue_length;
                        }
                    });
                    return;
                }
            }
        }

        // 强制重建或顺序不一致，按 display_order 排序
        const sortedStations = [...unloadingStations].sort((a, b) => {
            return (a.display_order || 0) - (b.display_order || 0);
        });

        // 清除现有内容
        container.innerHTML = '';

        // 创建文档片段一次性添加所有元素
        const fragment = document.createDocumentFragment();
        sortedStations.forEach(station => {
            const div = document.createElement('div');
            div.className = 'queue-item';
            div.draggable = true;
            div.dataset.stationId = station.id;
            div.dataset.stationType = 'unloading';
            div.innerHTML = `<span class="drag-handle">☰</span><span class="name">${station.name}</span><span class="length">${station.queue_length}</span>`;
            fragment.appendChild(div);
        });
        container.appendChild(fragment);

        this.initQueueDragEvents(container);
    }

    initQueueDragEvents(container) {
        const app = this;  // 保存 app 实例引用

        container.querySelectorAll('.queue-item').forEach(item => {
            item.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/plain', item.dataset.stationId);
                e.dataTransfer.setData('text/station-type', item.dataset.stationType);
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });

            item.addEventListener('dragend', () => {
                container.querySelectorAll('.queue-item').forEach(i => {
                    i.classList.remove('dragging', 'drag-over');
                });
            });

            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                const draggedId = e.dataTransfer.getData('text/plain');
                if (item.dataset.stationId !== draggedId) {
                    item.classList.add('drag-over');
                }
            });

            item.addEventListener('dragleave', () => {
                item.classList.remove('drag-over');
            });

            item.addEventListener('drop', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const draggedId = parseInt(e.dataTransfer.getData('text/plain'));
                const stationType = e.dataTransfer.getData('text/station-type');

                // 找到被拖拽的元素
                const draggedEl = container.querySelector(`[data-station-id="${draggedId}"]`);
                if (!draggedEl || draggedEl === item) {
                    return;
                }

                // 重新排序 DOM
                if (draggedEl.nextSibling === item) {
                    // 如果被拖拽元素正好在目标元素前面，不需要移动
                    // 但这里应该是 dragIdx < dropIdx 的情况已经被处理了
                }
                const items = [...container.querySelectorAll('.queue-item')];
                const draggedIdx = items.indexOf(draggedEl);
                const dropIdx = items.indexOf(item);

                if (draggedIdx < dropIdx) {
                    item.parentNode.insertBefore(draggedEl, item.nextSibling);
                } else {
                    item.parentNode.insertBefore(draggedEl, item);
                }

                // 更新状态中的 display_order
                const updatedItems = [...container.querySelectorAll('.queue-item')];
                const stationList = stationType === 'loading'
                    ? app.state.loading_stations
                    : app.state.unloading_stations;

                updatedItems.forEach((el, idx) => {
                    const elStationId = parseInt(el.dataset.stationId);
                    const station = stationList.find(s => s.id === elStationId);
                    if (station) {
                        station.display_order = idx;
                    }
                });

                // 保存到服务器
                app.skipNextStateUpdate = true;
                app.saveStationOrder();
            });
        });
    }

    async saveStationOrder() {

        const loadingOrder = (this.state.loading_stations || [])
            .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
            .map(s => s.id);

        const unloadingOrder = (this.state.unloading_stations || [])
            .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
            .map(s => s.id);

        const schemeId = await api.getActiveSchemeId();
        if (schemeId) {
            try {
                await api.put(`/api/schemes/${schemeId}/station-order`, {
                    loading_order: loadingOrder,
                    unloading_order: unloadingOrder
                });
            } catch (e) {
                console.error('Failed to save station order:', e);
            }
        }
    }

    updateTruckDetail() {
        const tbody = document.getElementById('truck-detail-body');
        if (!this.state || !tbody) return;

        const trucks = this.state.trucks || [];

        const stateLabels = {
            'idle': '空闲',
            'to_loading': '前往装载',
            'waiting_to_load': '等待装载',
            'loading': '装载中',
            'to_unloading': '前往卸料',
            'waiting_to_unload': '等待卸载',
            'unloading': '卸料中',
            'to_parking': '前往停车场'
        };

        tbody.innerHTML = trucks.map(truck => {
            const startX = truck.task_start_x !== null ? truck.task_start_x : '-';
            const startY = truck.task_start_y !== null ? truck.task_start_y : '-';
            const endX = truck.task_end_x !== null ? truck.task_end_x : '-';
            const endY = truck.task_end_y !== null ? truck.task_end_y : '-';

            // 路径信息
            let pathStr = '-';
            if (truck.path && truck.path.length > 0) {
                pathStr = truck.path.map(p => `(${p[0]},${p[1]})`).join('\n');
            }

            return `
                <tr>
                    <td>T${truck.id + 1}</td>
                    <td><span class="truck-state ${truck.state}">${stateLabels[truck.state] || truck.state}</span></td>
                    <td>(${truck.x}, ${truck.y})</td>
                    <td>(${startX}, ${startY})</td>
                    <td>(${endX}, ${endY})</td>
                    <td>${truck.load}</td>
                    <td>${truck.max_load}</td>
                    <td>${pathStr}</td>
                </tr>
            `;
        }).join('');
    }
}

// 启动应用
document.addEventListener('DOMContentLoaded', () => {
    const app = new TruckSimulatorApp();
    app.init();
    // 初始化配置面板
    configPanel = new ConfigPanel();
});
