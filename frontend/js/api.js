// API 通信模块

class ApiClient {
    constructor() {
        this.socket = null;
        this.listeners = {};
        this.baseUrl = '';  // 使用相对路径，假设后端和前端同源
    }

    connect() {
        return new Promise((resolve) => {
            this.socket = io();

            this.socket.on('connect', () => {
                console.log('Connected to server');
                resolve();
            });

            this.socket.on('state', (data) => {
                this._notify('state', data);
            });

            this.socket.on('disconnect', () => {
                console.log('Disconnected from server');
            });
        });
    }

    on(event, callback) {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(callback);
    }

    off(event, callback) {
        if (!this.listeners[event]) return;
        const index = this.listeners[event].indexOf(callback);
        if (index > -1) {
            this.listeners[event].splice(index, 1);
        }
    }

    _notify(event, data) {
        if (!this.listeners[event]) return;
        this.listeners[event].forEach(callback => callback(data));
    }

    sendControl(action, data = {}) {
        this.socket.emit('control', { action, ...data });
    }

    start() {
        this.sendControl('start');
    }

    pause() {
        this.sendControl('pause');
    }

    resume() {
        this.sendControl('resume');
    }

    reset() {
        this.sendControl('reset');
    }

    setSpeed(speed) {
        this.sendControl('speed', { speed });
    }

    setTruckCount(count) {
        this.sendControl('set_truck_count', { truck_count: count });
    }

    stop() {
        this.sendControl('stop');
    }

    // HTTP 请求方法
    async get(url) {
        const response = await fetch(this.baseUrl + url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
    }

    async put(url, data) {
        const response = await fetch(this.baseUrl + url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
    }

    async getActiveSchemeId() {
        try {
            const schemes = await this.get('/api/schemes');
            const active = schemes.find(s => s.is_active);
            return active ? active.id : (schemes.length > 0 ? schemes[0].id : null);
        } catch (e) {
            console.error('Failed to get active scheme:', e);
            return null;
        }
    }
}

// 全局 API 实例
const api = new ApiClient();
