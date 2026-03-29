// API 通信模块

class ApiClient {
    constructor() {
        this.socket = null;
        this.listeners = {};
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
}

// 全局 API 实例
const api = new ApiClient();
