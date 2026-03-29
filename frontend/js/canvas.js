// Canvas 渲染模块

class SimulationCanvas {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        this.stationClickEnabled = false;
        this.stationClickCallback = null;
        this.editModeDragInitialized = false;
        this.selectedRoadNodeId = null;  // 选中的道路节点（用于添加边）
        this.selectedStation = null;  // 选中的站点（用于添加边和移动）
        this.selectedParking = false;  // 选中的停车场
        this.hoveredNodeX = undefined;
        this.hoveredNodeY = undefined;
    }

    clear() {
        this.ctx.fillStyle = '#0d1117';
        this.ctx.fillRect(0, 0, this.width, this.height);
    }

    // 绘制道路网络
    drawRoads(state) {
        if (!state.road_nodes) return;

        const ctx = this.ctx;
        const nodes = state.road_nodes;
        const edges = state.road_edges || [];
        const laneWidth = 10;

        // 绘制双车道
        edges.forEach(([id1, id2]) => {
            const n1 = nodes[id1];
            const n2 = nodes[id2];
            if (!n1 || !n2) return;

            // 计算方向向量和法向量
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            if (length < 1) return;

            // 法向量
            const nx = -dy / length;
            const ny = dx / length;

            // 左车道和右车道的偏移
            const offset = laneWidth;

            // 绘制左车道（较浅）
            ctx.strokeStyle = '#374151';
            ctx.lineWidth = laneWidth;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(n1.x + nx * offset, n1.y + ny * offset);
            ctx.lineTo(n2.x + nx * offset, n2.y + ny * offset);
            ctx.stroke();

            // 绘制右车道（较深）
            ctx.strokeStyle = '#1f2937';
            ctx.beginPath();
            ctx.moveTo(n1.x - nx * offset, n1.y - ny * offset);
            ctx.lineTo(n2.x - nx * offset, n2.y - ny * offset);
            ctx.stroke();
        });

        // 绘制车道分隔虚线
        ctx.strokeStyle = '#4b5563';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);

        edges.forEach(([id1, id2]) => {
            const n1 = nodes[id1];
            const n2 = nodes[id2];
            if (!n1 || !n2) return;

            ctx.beginPath();
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
            ctx.stroke();
        });

        ctx.setLineDash([]);

        // 绘制道路节点
        this.drawRoadNodes(nodes);
    }

    // 绘制道路节点
    drawRoadNodes(nodes) {
        const ctx = this.ctx;

        Object.entries(nodes).forEach(([nodeId, node]) => {
            // 跳过负数ID的节点（这些是站点或停车场，已经在其他地方绘制）
            const id = parseInt(nodeId);
            if (id < 0) return;

            // 绘制节点圆点
            ctx.beginPath();
            ctx.arc(node.x, node.y, 8, 0, Math.PI * 2);
            ctx.fillStyle = '#6b7280';
            ctx.fill();

            // 编辑模式下显示更大的边框
            if (this.editMode) {
                ctx.strokeStyle = '#9ca3af';
                ctx.lineWidth = 2;
                ctx.stroke();
            }

            // 如果节点被选中，显示选中状态
            if (this.selectedRoadNodeId === parseInt(nodeId)) {
                ctx.beginPath();
                ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 3;
                ctx.stroke();
            }
        });

        // 如果有选中节点，显示连接预览线
        if (this.editMode && this.selectedRoadNodeId !== null && this.hoveredNodeX !== undefined) {
            const selectedNode = nodes[this.selectedRoadNodeId];
            if (selectedNode) {
                ctx.beginPath();
                ctx.moveTo(selectedNode.x, selectedNode.y);
                ctx.lineTo(this.hoveredNodeX, this.hoveredNodeY);
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.stroke();
                ctx.setLineDash([]);
            }
        }
    }

    // 绘制站点
    drawStations(state) {
        const ctx = this.ctx;
        const loadingStations = state.loading_stations || [];
        const unloadingStations = state.unloading_stations || [];

        // 绘制装载站
        loadingStations.forEach((station, index) => {
            const label = station.name || 'L' + (index + 1);
            const isSelected = this.selectedStation &&
                this.selectedStation.type === 'loading' &&
                this.selectedStation.id === station.id;
            this.drawStation(station, '#22c55e', label, isSelected);
        });

        // 绘制卸料站
        unloadingStations.forEach((station, index) => {
            const label = station.name || 'U' + (index + 1);
            const isSelected = this.selectedStation &&
                this.selectedStation.type === 'unloading' &&
                this.selectedStation.id === station.id;
            this.drawStation(station, '#ef4444', label, isSelected);
        });

        // 绘制停车场
        if (state.parking) {
            this.drawParking(state.parking, this.selectedParking);
        }
    }

    drawParking(parking, isSelected = false) {
        const ctx = this.ctx;
        const x = parking.x;
        const y = parking.y;
        const radius = 35;

        // 绘制停车场圆形
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#6366f140';
        ctx.fill();
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 绘制选中状态（黄色外圈）
        if (isSelected) {
            ctx.beginPath();
            ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3;
            ctx.stroke();
        }

        // 绘制标签
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P', x, y);
    }

    drawStation(station, color, label, isSelected = false) {
        const ctx = this.ctx;
        const x = station.x;
        const y = station.y;
        const radius = 25;

        // 绘制站点圆形
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = color + '40';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.stroke();

        // 绘制选中状态（黄色外圈）
        if (isSelected) {
            ctx.beginPath();
            ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3;
            ctx.stroke();
        }

        // 绘制标签
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y);

        // 绘制队列指示
        const queueLength = station.queue_length || 0;
        if (queueLength > 0) {
            ctx.fillStyle = '#ff9800';
            ctx.font = '12px Arial';
            ctx.fillText(`Q:${queueLength}`, x, y + radius + 15);
        }
    }

    // 绘制矿卡
    drawTrucks(state) {
        const ctx = this.ctx;
        const trucks = state.trucks || [];

        trucks.forEach(truck => {
            this.drawTruck(truck);
        });
    }

    drawTruck(truck) {
        const ctx = this.ctx;
        const x = truck.x;
        const y = truck.y;
        const angle = truck.angle;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);

        // 车身
        const truckLength = 20;
        const truckWidth = 10;

        // 车厢
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(-truckLength / 2, -truckWidth / 2, truckLength, truckWidth);

        // 驾驶室
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(truckLength / 4, -truckWidth / 2, truckLength / 3, truckWidth);

        // 载重指示
        if (truck.load > 0) {
            const loadRatio = truck.load / truck.max_load;
            ctx.fillStyle = `rgba(251, 191, 36, ${loadRatio})`;
            ctx.fillRect(-truckLength / 2 + 2, -truckWidth / 2 + 2,
                        truckLength - 4, truckWidth - 4);
        }

        ctx.restore();

        // 矿卡编号（显示在车身上方）
        ctx.fillStyle = '#fff';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('T' + (truck.id + 1), x, y - 18);

        // 状态指示
        this.drawTruckStateIndicator(truck);
    }

    drawTruckStateIndicator(truck) {
        const ctx = this.ctx;
        const x = truck.x;
        const y = truck.y;

        // 根据状态显示不同颜色的小点
        let stateColor = '#666';
        if (truck.state === 'idle') stateColor = '#666';
        else if (truck.state === 'to_loading' || truck.state === 'to_unloading' || truck.state === 'to_parking') stateColor = '#3b82f6';
        else if (truck.state === 'waiting_to_load' || truck.state === 'waiting_to_unload') stateColor = '#8b5cf6';
        else if (truck.state === 'loading' || truck.state === 'unloading') stateColor = '#f59e0b';

        ctx.beginPath();
        ctx.arc(x, y + 22, 4, 0, Math.PI * 2);
        ctx.fillStyle = stateColor;
        ctx.fill();
    }

    // 绘制图例
    drawLegend() {
        const ctx = this.ctx;
        const x = 10;
        let y = 10;

        ctx.font = '12px Arial';
        ctx.textAlign = 'left';

        const items = [
            { color: '#6366f1', text: '停车场' },
            { color: '#22c55e', text: '装载站' },
            { color: '#ef4444', text: '卸料站' },
            { color: '#3b82f6', text: '矿卡(移动中)' },
            { color: '#8b5cf6', text: '矿卡(等待中)' },
            { color: '#f59e0b', text: '矿卡(装/卸料)' },
            { color: '#666', text: '矿卡(空闲)' }
        ];

        items.forEach(item => {
            ctx.fillStyle = item.color;
            ctx.beginPath();
            ctx.arc(x + 5, y, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#aaa';
            ctx.fillText(item.text, x + 15, y + 4);
            y += 18;
        });
    }

    // 渲染整个场景
    render(state) {
        this.clear();
        this.drawRoads(state);
        this.drawStations(state);
        this.drawTrucks(state);
        this.drawLegend();
    }

    // 检测点击是否在站点上
    hitTestStation(x, y, state) {
        const stations = [
            ...(state.loading_stations || []).map(s => ({...s, type: 'loading'})),
            ...(state.unloading_stations || []).map(s => ({...s, type: 'unloading'}))
        ];

        for (const station of stations) {
            const dx = x - station.x;
            const dy = y - station.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= 30) {
                return station;
            }
        }
        return null;
    }

    // 设置点击回调
    onStationClick(callback) {
        this.stationClickCallback = callback;
    }

    // 设置站点点击是否启用
    setStationClickEnabled(enabled) {
        this.stationClickEnabled = enabled;
    }

    // 存储当前状态用于点击检测
    setCurrentState(state) {
        this.currentState = state;
    }

    // 初始化点击事件
    initClickEvents() {
        this.canvas.addEventListener('click', (e) => {
            // 编辑模式下禁用点击弹窗（通过 setStationClickEnabled 控制）
            // 编辑模式下使用站点选中机制，双击才弹窗
            if (!this.stationClickEnabled) return;

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            if (this.currentState) {
                const station = this.hitTestStation(x, y, this.currentState);
                if (station && this.stationClickCallback) {
                    this.stationClickCallback(station);
                }
            }
        });
    }

    // 设置拖拽回调
    setDragCallbacks(onDropStation, onMoveStation, onDeleteStation, onDropRoadNode) {
        this.onDropStation = onDropStation;
        this.onMoveStation = onMoveStation;
        this.onDeleteStation = onDeleteStation;
        this.onDropRoadNode = onDropRoadNode;
    }

    // 初始化拖拽事件
    initDragEvents() {
        const canvasContainer = this.canvas.parentElement;
        let draggedType = null;
        let isDraggingStation = false;
        let draggedStation = null;
        let dragStartX = 0;
        let dragStartY = 0;

        // 拖拽源事件
        document.querySelectorAll('.drag-source').forEach(el => {
            el.addEventListener('dragstart', (e) => {
                draggedType = e.target.closest('.drag-source').dataset.stationType;
                e.dataTransfer.setData('text/plain', draggedType);
                e.dataTransfer.effectAllowed = 'copy';
            });

            el.addEventListener('dragend', () => {
                draggedType = null;
            });
        });

        // 画布拖拽事件
        this.canvas.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            canvasContainer.classList.add('drag-over');
        });

        this.canvas.addEventListener('dragleave', () => {
            canvasContainer.classList.remove('drag-over');
        });

        this.canvas.addEventListener('drop', (e) => {
            e.preventDefault();
            canvasContainer.classList.remove('drag-over');

            if (draggedType) {
                const rect = this.canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;

                if (draggedType === 'road_node' && this.onDropRoadNode) {
                    this.onDropRoadNode(draggedType, x, y);
                } else if ((draggedType === 'loading' || draggedType === 'unloading') && this.onDropStation) {
                    this.onDropStation(draggedType, x, y);
                }
            }

            draggedType = null;
        });

        // 站点拖拽移动
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return; // 只响应左键
            if (this.editMode) return; // 编辑模式下不处理，由 initEditModeDrag 处理

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const station = this.hitTestStation(x, y, this.currentState);
            if (station && this.onMoveStation) {
                isDraggingStation = true;
                draggedStation = station;
                dragStartX = x;
                dragStartY = y;
                this.canvas.style.cursor = 'grabbing';
            }
        });

        this.canvas.addEventListener('mousemove', (e) => {
            if (!isDraggingStation || !draggedStation) return;

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // 实时更新站点位置（视觉上）
            const dx = x - dragStartX;
            const dy = y - dragStartY;

            if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                // 通知移动
                this.onMoveStation(draggedStation, dx, dy);
                dragStartX = x;
                dragStartY = y;
            }
        });

        this.canvas.addEventListener('mouseup', () => {
            if (isDraggingStation) {
                isDraggingStation = false;
                draggedStation = null;
                this.canvas.style.cursor = 'default';
            }
        });

        this.canvas.addEventListener('mouseleave', () => {
            if (isDraggingStation) {
                isDraggingStation = false;
                draggedStation = null;
                this.canvas.style.cursor = 'default';
            }
        });

        // 右键删除站点
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // 右键点击在站点上 -> 删除站点（先清除选中状态，避免删除取消后仍高亮）
            const station = this.hitTestStation(x, y, this.currentState);
            if (station && this.onDeleteStation) {
                // 清除站点选中状态（如果之前有选中）
                if (this.selectedStation !== null) {
                    this.selectedStation = null;
                    this.render(this.currentState);
                }
                this.onDeleteStation(station);
                return;
            }

            // 编辑模式下
            if (this.editMode) {
                // 右键点击在道路节点上 -> 删除道路节点
                const nodeId = this.hitTestRoadNode(x, y);
                if (nodeId !== null && this.onDeleteNode) {
                    this.onDeleteNode(nodeId);
                    return;
                }

                // 右键点击在道路上 -> 删除道路边
                const edge = this.hitTestRoadEdge(x, y);
                if (edge && this.onDeleteEdge) {
                    this.onDeleteEdge(edge);
                    return;
                }

                // 右键点击在空白处 -> 不做任何操作
            }
        });
    }

    // 检测道路边点击
    hitTestRoadEdge(x, y) {
        if (!this.currentState || !this.currentState.road_nodes || !this.currentState.road_edges) return null;

        const nodes = this.currentState.road_nodes;
        const edges = this.currentState.road_edges;
        const threshold = 10;

        for (const [id1, id2] of edges) {
            const n1 = nodes[id1];
            const n2 = nodes[id2];
            if (!n1 || !n2) continue;

            // 计算点到线段的距离
            const dist = this.pointToSegmentDistance(x, y, n1.x, n1.y, n2.x, n2.y);
            if (dist < threshold) {
                return [id1, id2];
            }
        }
        return null;
    }

    // 计算点到线段的距离
    pointToSegmentDistance(px, py, x1, y1, x2, y2) {
        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;

        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;

        if (lenSq !== 0) {
            param = dot / lenSq;
        }

        let xx, yy;

        if (param < 0) {
            xx = x1;
            yy = y1;
        } else if (param > 1) {
            xx = x2;
            yy = y2;
        } else {
            xx = x1 + param * C;
            yy = y1 + param * D;
        }

        const dx = px - xx;
        const dy = py - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }

    // 设置编辑模式
    setEditMode(enabled) {
        this.editMode = enabled;
        this.selectedRoadNodeId = null;
        this.selectedStation = null;
        this.selectedParking = false;
        this.hoveredNodeX = undefined;
        this.hoveredNodeY = undefined;
        if (enabled) {
            this.canvas.style.cursor = 'move';
        } else {
            this.canvas.style.cursor = 'default';
            // 退出编辑模式时重置标志，以便下次进入时可以重新初始化
            this.editModeDragInitialized = false;
        }
    }

    // 设置编辑模式回调
    setEditModeCallbacks(onMoveStation, onMoveRoadNode, onMoveParking, onAddNode, onDeleteNode, onAddEdge, onDeleteEdge, onEditStation) {
        this.onMoveStationEdit = onMoveStation;
        this.onMoveRoadNode = onMoveRoadNode;
        this.onMoveParking = onMoveParking;
        this.onAddNode = onAddNode;
        this.onDeleteNode = onDeleteNode;
        this.onAddEdge = onAddEdge;
        this.onDeleteEdge = onDeleteEdge;
        this.onEditStation = onEditStation;

        // 只在编辑模式下且未初始化时才初始化拖拽事件
        if (this.editMode && !this.editModeDragInitialized) {
            this.editModeDragInitialized = true;
            this.initEditModeDrag();
        }
    }

    // 检测道路节点点击
    hitTestRoadNode(x, y) {
        if (!this.currentState || !this.currentState.road_nodes) return null;

        const nodes = this.currentState.road_nodes;
        for (const [nodeId, node] of Object.entries(nodes)) {
            const dx = x - node.x;
            const dy = y - node.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= 15) {
                return parseInt(nodeId);
            }
        }
        return null;
    }

    // 获取站点在道路网络中的节点ID
    getStationNodeId(station, type) {
        // 找到站点在站点列表中的索引
        const stations = type === 'loading'
            ? (this.currentState.loading_stations || [])
            : (this.currentState.unloading_stations || []);

        const index = stations.findIndex(s => s.id === station.id || s.station_id === station.id);
        if (index === -1) return null;

        // 装载站: -1, -2, -3, ...
        // 卸载站: -101, -102, ...
        if (type === 'loading') {
            return -(index + 1);
        } else {
            return -(100 + index + 1);
        }
    }

    // 检测停车场点击
    hitTestParking(x, y) {
        if (!this.currentState || !this.currentState.parking) return false;

        const p = this.currentState.parking;
        const dx = x - p.x;
        const dy = y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        return dist <= 40;
    }

    // 编辑模式拖动事件
    initEditModeDrag() {
        // 由 setEditModeCallbacks 控制是否需要初始化，不再在此处检查

        let isDragging = false;
        let dragTarget = null;
        let dragType = null;
        let dragStartX = 0;
        let dragStartY = 0;

        this.canvas.addEventListener('mousedown', (e) => {
            if (!this.editMode) return;
            if (e.button !== 0) return; // 只响应左键

            console.log('[Canvas] mousedown in editMode, x:', e.clientX, 'y:', e.clientY);

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // 检测点击了什么
            const station = this.hitTestStation(x, y, this.currentState);
            console.log('[Canvas] hitTestStation result:', station);
            if (station) {
                // 使用 hitTestStation 返回的 type 属性
                const stationType = station.type || 'loading';

                // 如果已有选中的道路节点，点击站点则添加边
                if (this.selectedRoadNodeId !== null) {
                    const stationNodeId = this.getStationNodeId(station, stationType);
                    if (this.onAddEdge) {
                        this.onAddEdge(this.selectedRoadNodeId, stationNodeId);
                    }
                    this.selectedRoadNodeId = null;
                    this.render(this.currentState);
                    return;
                }

                // 如果已有选中的停车场，点击站点则添加边
                if (this.selectedParking) {
                    const stationNodeId = this.getStationNodeId(station, stationType);
                    if (this.onAddEdge) {
                        this.onAddEdge(-999, stationNodeId);
                    }
                    this.selectedParking = false;
                    this.render(this.currentState);
                    return;
                }

                // 如果已有选中的站点，点击另一个站点则添加边
                if (this.selectedStation !== null) {
                    const stationNodeId = this.getStationNodeId(station, stationType);
                    const selectedNodeId = this.getStationNodeId(this.selectedStation, this.selectedStation.type);
                    if (this.onAddEdge) {
                        this.onAddEdge(selectedNodeId, stationNodeId);
                    }
                    // 选中新的站点
                    this.selectedStation = { ...station, type: stationType };
                    this.render(this.currentState);
                    return;
                }

                // 点击站点 -> 选中并开始拖动
                console.log('[Canvas] Selecting station and starting drag');
                this.selectedStation = { ...station, type: stationType };
                this.render(this.currentState);
                isDragging = true;
                dragTarget = station;
                dragType = 'station';
                dragStartX = x;
                dragStartY = y;
                this.canvas.style.cursor = 'grabbing';
                return;
            }

            const nodeId = this.hitTestRoadNode(x, y);
            console.log('[Canvas] hitTestRoadNode result:', nodeId);
            if (nodeId !== null) {
                // 如果有选中的停车场，点击道路节点则添加边
                if (this.selectedParking) {
                    if (this.onAddEdge) {
                        this.onAddEdge(-999, nodeId);
                    }
                    this.selectedParking = false;
                    this.render(this.currentState);
                    return;
                }

                // 如果有选中的站点，点击道路节点则添加边
                if (this.selectedStation !== null) {
                    const stationNodeId = this.getStationNodeId(this.selectedStation, this.selectedStation.type);
                    if (this.onAddEdge) {
                        this.onAddEdge(stationNodeId, nodeId);
                    }
                    // 保持站点选中状态
                    this.render(this.currentState);
                    return;
                }

                // 如果有选中的道路节点，点击另一个节点则创建边
                if (this.selectedRoadNodeId !== null && this.selectedRoadNodeId !== nodeId) {
                    // 添加边
                    if (this.onAddEdge) {
                        this.onAddEdge(this.selectedRoadNodeId, nodeId);
                    }
                    this.selectedRoadNodeId = null;
                    this.render(this.currentState);
                    return;
                }

                // 否则点击道路节点 -> 选中并开始拖动
                console.log('[Canvas] Selecting road node and starting drag');
                this.selectedRoadNodeId = nodeId;
                isDragging = true;
                dragTarget = nodeId;
                dragType = 'roadNode';
                dragStartX = x;
                dragStartY = y;
                this.canvas.style.cursor = 'grabbing';
                this.render(this.currentState);
                return;
            }

            const parkingHit = this.hitTestParking(x, y);
            console.log('[Canvas] hitTestParking result:', parkingHit);
            if (parkingHit) {
                // 如果已有选中的道路节点，点击停车场则添加边
                if (this.selectedRoadNodeId !== null) {
                    if (this.onAddEdge) {
                        this.onAddEdge(this.selectedRoadNodeId, -999);
                    }
                    this.selectedRoadNodeId = null;
                    this.render(this.currentState);
                    return;
                }

                // 如果已有选中的站点，点击停车场则添加边
                if (this.selectedStation !== null) {
                    const stationNodeId = this.getStationNodeId(this.selectedStation, this.selectedStation.type);
                    if (this.onAddEdge) {
                        this.onAddEdge(stationNodeId, -999);
                    }
                    // 保持站点选中状态
                    this.render(this.currentState);
                    return;
                }

                // 否则点击停车场 -> 开始拖动，不选中
                console.log('[Canvas] Starting parking drag');
                this.selectedParking = true;
                this.render(this.currentState);
                isDragging = true;
                dragTarget = 'parking';
                dragType = 'parking';
                dragStartX = x;
                dragStartY = y;
                this.canvas.style.cursor = 'grabbing';
                return;
            }

            // 点击空白区域：取消选中
            if (this.selectedRoadNodeId !== null || this.selectedStation !== null || this.selectedParking) {
                // 取消选中（道路节点、站点和停车场）
                this.selectedRoadNodeId = null;
                this.selectedStation = null;
                this.selectedParking = false;
                this.render(this.currentState);
            }
        });

        this.canvas.addEventListener('mousemove', (e) => {
            if (!isDragging || !this.editMode) return;

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const dx = x - dragStartX;
            const dy = y - dragStartY;
            dragStartX = x;
            dragStartY = y;

            if (dragType === 'station' && dragTarget && this.onMoveStationEdit) {
                this.onMoveStationEdit(dragTarget, dx, dy);
                this.render(this.currentState);
            } else if (dragType === 'roadNode' && this.onMoveRoadNode) {
                this.onMoveRoadNode(dragTarget, dx, dy);
                this.render(this.currentState);
            } else if (dragType === 'parking' && this.onMoveParking) {
                this.onMoveParking(dx, dy);
                this.render(this.currentState);
            }
        });

        this.canvas.addEventListener('mouseup', () => {
            isDragging = false;
            dragTarget = null;
            dragType = null;
            if (this.editMode) {
                this.canvas.style.cursor = 'move';
            }
        });

        this.canvas.addEventListener('mouseleave', () => {
            isDragging = false;
            dragTarget = null;
            dragType = null;
            if (this.editMode) {
                this.canvas.style.cursor = 'move';
            }
        });

        // 双击站点编辑
        this.canvas.addEventListener('dblclick', (e) => {
            if (!this.editMode) return;

            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const station = this.hitTestStation(x, y, this.currentState);
            if (station && this.onEditStation) {
                this.onEditStation(station);
            }
        });
    }
}
