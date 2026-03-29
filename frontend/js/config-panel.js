// 配置面板模块

class ConfigPanel {
    constructor() {
        this.currentScheme = null;
        this.currentStationType = 'loading';
        this.init();
    }

    init() {
        this.bindEvents();
        this.loadSchemes();
    }

    bindEvents() {
        // 标签页切换
        document.getElementById('tab-config').addEventListener('click', () => {
            document.getElementById('tab-config').classList.add('active');
            document.getElementById('tab-simulation').classList.remove('active');
            document.getElementById('tab-truck-detail').classList.remove('active');
            document.getElementById('config-view').style.display = 'block';
            document.getElementById('simulation-view').style.display = 'none';
            document.getElementById('truck-detail-view').style.display = 'none';
            this.loadSchemes();
        });

        // 创建方案
        document.getElementById('btn-create-scheme').addEventListener('click', () => {
            this.createScheme();
        });

        // 导入配置
        document.getElementById('btn-import-config').addEventListener('click', () => {
            const name = document.getElementById('new-scheme-name').value || '新方案';
            this.createScheme(name);
        });

        // 保存车辆配置
        document.getElementById('btn-save-truck-config').addEventListener('click', () => {
            this.saveTruckConfig();
        });

        // 保存停车场配置
        document.getElementById('btn-save-parking-config').addEventListener('click', () => {
            this.saveParkingConfig();
        });

        // 站点类型切换
        document.querySelectorAll('.station-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                document.querySelectorAll('.station-tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
                this.currentStationType = e.target.dataset.type;
                this.renderStations();
            });
        });

        // 添加站点
        document.getElementById('btn-add-station').addEventListener('click', () => {
            this.addStation();
        });

        // 加载配置
        document.getElementById('btn-load-config').addEventListener('click', () => {
            this.loadConfigToEngine();
        });

        // 模态框
        this.initModal();
    }

    initModal() {
        const modal = document.getElementById('station-modal');
        const modalContent = document.getElementById('modal-draggable');
        const closeBtn = modal.querySelector('.modal-close');
        const modalHeader = modalContent.querySelector('.modal-header');

        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });

        document.getElementById('station-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveStation();
        });

        document.getElementById('btn-delete-station').addEventListener('click', () => {
            this.deleteStation();
        });

        // 拖动功能
        let isDragging = false;
        let startX, startY, initialX, initialY;

        modalHeader.addEventListener('mousedown', (e) => {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = modalContent.getBoundingClientRect();
            initialX = rect.left;
            initialY = rect.top;
            modalContent.style.transition = 'none';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            modalContent.style.left = initialX + dx + 'px';
            modalContent.style.top = initialY + dy + 'px';
            modalContent.style.transform = 'none';
        });

        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                modalContent.style.transition = '';
            }
        });
    }

    async loadSchemes() {
        try {
            const response = await fetch('/api/schemes');
            const schemes = await response.json();
            this.renderSchemes(schemes);
        } catch (error) {
            console.error('加载配置方案失败:', error);
        }
    }

    renderSchemes(schemes) {
        const container = document.getElementById('scheme-list');
        if (schemes.length === 0) {
            container.innerHTML = '<p class="empty-tip">暂无配置方案，请创建新方案</p>';
            return;
        }

        container.innerHTML = schemes.map(s => `
            <div class="scheme-item ${s.is_active ? 'active' : ''}" data-id="${s.id}">
                <span class="scheme-name">${s.name}</span>
                ${s.is_active ? '<span class="active-tag">当前使用</span>' : ''}
                <button class="btn-delete" data-id="${s.id}">删除</button>
            </div>
        `).join('');

        // 绑定点击事件
        container.querySelectorAll('.scheme-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (e.target.classList.contains('btn-delete')) {
                    this.deleteScheme(parseInt(e.target.dataset.id));
                    return;
                }
                this.selectScheme(parseInt(item.dataset.id));
            });
        });
    }

    async createScheme(name = '新配置方案', importFrom = null) {
        try {
            const response = await fetch('/api/schemes', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({name, import_from: importFrom})
            });
            const result = await response.json();
            this.loadSchemes();
            this.selectScheme(result.id);
        } catch (error) {
            console.error('创建方案失败:', error);
        }
    }

    async deleteScheme(schemeId) {
        if (!confirm('确定要删除此配置方案吗？')) return;
        try {
            await fetch(`/api/schemes/${schemeId}`, {method: 'DELETE'});
            this.loadSchemes();
            this.currentScheme = null;
            document.getElementById('truck-config-section').style.display = 'none';
            document.getElementById('parking-config-section').style.display = 'none';
            document.getElementById('stations-config-section').style.display = 'none';
            document.getElementById('load-config-section').style.display = 'none';
        } catch (error) {
            console.error('删除方案失败:', error);
        }
    }

    async selectScheme(schemeId) {
        this.currentScheme = schemeId;
        document.querySelectorAll('.scheme-item').forEach(item => {
            item.classList.toggle('active', parseInt(item.dataset.id) === schemeId);
        });

        try {
            const response = await fetch(`/api/schemes/${schemeId}`);
            const config = await response.json();

            // 显示配置区域
            document.getElementById('truck-config-section').style.display = 'block';
            document.getElementById('parking-config-section').style.display = 'block';
            document.getElementById('stations-config-section').style.display = 'block';
            document.getElementById('load-config-section').style.display = 'block';

            // 渲染车辆配置
            this.renderTruckConfig(config.truck);

            // 获取并渲染停车场配置
            const parkingRes = await fetch(`/api/schemes/${schemeId}/parking`);
            const parking = await parkingRes.json();
            this.renderParkingConfig(parking);

            // 渲染站点配置
            this.configData = config;
            this.renderStations();
        } catch (error) {
            console.error('加载配置失败:', error);
        }
    }

    renderTruckConfig(truck) {
        const container = document.getElementById('truck-config-form');
        container.innerHTML = `
            <div class="form-group">
                <label>矿卡数量:</label>
                <input type="number" id="config-truck-count" min="1" max="50" value="${truck?.count || 15}">
            </div>
            <div class="form-group">
                <label>最大速度:</label>
                <input type="number" id="config-max-speed" min="1" value="${truck?.max_speed || 80}">
            </div>
            <div class="form-group">
                <label>加速度:</label>
                <input type="number" id="config-acceleration" min="0" value="${truck?.acceleration || 30}">
            </div>
            <div class="form-group">
                <label>减速度:</label>
                <input type="number" id="config-deceleration" min="0" value="${truck?.deceleration || 50}">
            </div>
            <div class="form-group">
                <label>转向速度:</label>
                <input type="number" id="config-turn-speed" min="0" step="0.1" value="${truck?.turn_speed || 2.0}">
            </div>
            <div class="form-group">
                <label>最大载重:</label>
                <input type="number" id="config-max-load" min="1" value="${truck?.max_load || 100}">
            </div>
            <div class="form-group">
                <label>装载时间(秒):</label>
                <input type="number" id="config-load-time" min="0" step="0.1" value="${truck?.load_time || 5.0}">
            </div>
            <div class="form-group">
                <label>卸载时间(秒):</label>
                <input type="number" id="config-unload-time" min="0" step="0.1" value="${truck?.unload_time || 3.0}">
            </div>
        `;
    }

    renderStations() {
        const container = document.getElementById('stations-list');
        const stations = this.currentStationType === 'loading'
            ? this.configData?.loading_stations || []
            : this.configData?.unloading_stations || [];

        if (stations.length === 0) {
            container.innerHTML = '<p class="empty-tip">暂无站点</p>';
            return;
        }

        container.innerHTML = stations.map(s => `
            <div class="station-item" data-id="${s.id}" data-station-id="${s.station_id || s.id}">
                <span class="station-name">${s.name} (${s.x}, ${s.y})</span>
                <span class="station-info">服务: ${s.service_rate} | 队列: ${s.queue_limit}</span>
                <button class="btn-edit" data-id="${s.id}">编辑</button>
            </div>
        `).join('');

        // 绑定编辑事件
        container.querySelectorAll('.btn-edit').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const stationId = parseInt(btn.dataset.id);
                this.editStation(stationId);
            });
        });
    }

    editStation(stationId) {
        const stations = this.currentStationType === 'loading'
            ? this.configData?.loading_stations || []
            : this.configData?.unloading_stations || [];

        const station = stations.find(s => s.id === stationId);
        if (!station) return;

        document.getElementById('station-db-id').value = stationId;
        document.getElementById('station-type').value = this.currentStationType;
        document.getElementById('station-name').value = station.name;
        document.getElementById('station-x').value = station.x;
        document.getElementById('station-y').value = station.y;
        document.getElementById('station-service-rate').value = station.service_rate;
        document.getElementById('station-queue-limit').value = station.queue_limit;

        document.getElementById('station-modal').style.display = 'block';
    }

    async saveStation() {
        const stationId = parseInt(document.getElementById('station-db-id').value);
        const stationType = document.getElementById('station-type').value;
        const data = {
            name: document.getElementById('station-name').value,
            x: parseFloat(document.getElementById('station-x').value),
            y: parseFloat(document.getElementById('station-y').value),
            service_rate: parseFloat(document.getElementById('station-service-rate').value),
            queue_limit: parseInt(document.getElementById('station-queue-limit').value)
        };

        try {
            const endpoint = stationType === 'loading'
                ? `/api/schemes/${this.currentScheme}/stations/loading`
                : `/api/schemes/${this.currentScheme}/stations/unloading`;

            await fetch(`${endpoint}/${stationId}`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            });

            document.getElementById('station-modal').style.display = 'none';

            // 重新加载配置到仿真引擎
            await fetch(`/api/schemes/${this.currentScheme}/load`, {method: 'POST'});

            // 刷新配置面板显示
            this.selectScheme(this.currentScheme);
        } catch (error) {
            console.error('保存站点失败:', error);
        }
    }

    async deleteStation() {
        if (!confirm('确定要删除此站点吗？')) return;

        const stationId = parseInt(document.getElementById('station-db-id').value);
        const stationType = document.getElementById('station-type').value;

        try {
            const endpoint = stationType === 'loading'
                ? `/api/schemes/${this.currentScheme}/stations/loading`
                : `/api/schemes/${this.currentScheme}/stations/unloading`;

            await fetch(`${endpoint}/${stationId}`, {method: 'DELETE'});

            document.getElementById('station-modal').style.display = 'none';
            this.selectScheme(this.currentScheme);
        } catch (error) {
            console.error('删除站点失败:', error);
        }
    }

    async addStation() {
        const endpoint = this.currentStationType === 'loading'
            ? `/api/schemes/${this.currentScheme}/stations/loading`
            : `/api/schemes/${this.currentScheme}/stations/unloading`;

        const newStation = {
            name: this.currentStationType === 'loading' ? '新装载站' : '新卸载站',
            x: 100,
            y: 100,
            service_rate: 1.0,
            queue_limit: 5
        };

        try {
            await fetch(endpoint, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(newStation)
            });
            this.selectScheme(this.currentScheme);
        } catch (error) {
            console.error('添加站点失败:', error);
        }
    }

    async saveTruckConfig() {
        const data = {
            count: parseInt(document.getElementById('config-truck-count').value),
            max_speed: parseFloat(document.getElementById('config-max-speed').value),
            acceleration: parseFloat(document.getElementById('config-acceleration').value),
            deceleration: parseFloat(document.getElementById('config-deceleration').value),
            turn_speed: parseFloat(document.getElementById('config-turn-speed').value),
            max_load: parseFloat(document.getElementById('config-max-load').value),
            load_time: parseFloat(document.getElementById('config-load-time').value),
            unload_time: parseFloat(document.getElementById('config-unload-time').value)
        };

        try {
            await fetch(`/api/schemes/${this.currentScheme}/truck-config`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            });
            alert('车辆配置已保存');
        } catch (error) {
            console.error('保存配置失败:', error);
        }
    }

    renderParkingConfig(parking) {
        const container = document.getElementById('parking-config-form');
        container.innerHTML = `
            <div class="form-group">
                <label>X 坐标:</label>
                <input type="number" id="config-parking-x" value="${parking?.x || 600}">
            </div>
            <div class="form-group">
                <label>Y 坐标:</label>
                <input type="number" id="config-parking-y" value="${parking?.y || 760}">
            </div>
        `;
    }

    async saveParkingConfig() {
        const data = {
            x: parseFloat(document.getElementById('config-parking-x').value),
            y: parseFloat(document.getElementById('config-parking-y').value)
        };

        try {
            await fetch(`/api/schemes/${this.currentScheme}/parking`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            });
            alert('停车场配置已保存');
        } catch (error) {
            console.error('保存停车场配置失败:', error);
        }
    }

    async loadConfigToEngine() {
        try {
            await fetch(`/api/schemes/${this.currentScheme}/load`, {method: 'POST'});
            alert('配置已加载到仿真引擎');

            // 切换回仿真视图
            document.getElementById('tab-simulation').click();
        } catch (error) {
            console.error('加载配置失败:', error);
        }
    }
}

// 全局实例
let configPanel;
