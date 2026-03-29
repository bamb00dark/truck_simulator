import sys
import os

# 项目根目录
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE_DIR)

import eventlet
eventlet.monkey_patch()

import time
from flask import Flask, render_template, send_from_directory
from flask_socketio import SocketIO
from backend.simulation.engine import SimulationEngine
from backend.api.routes import init_routes

app = Flask(__name__,
            template_folder=os.path.join(BASE_DIR, 'frontend'),
            static_folder=os.path.join(BASE_DIR, 'frontend'))
app.config['SECRET_KEY'] = 'truck-simulator-secret'

socketio = SocketIO(app, cors_allowed_origins="*", async_mode='eventlet')

# 创建仿真引擎
engine = SimulationEngine()

# 初始化路由
api_bp = init_routes(socketio, engine)
app.register_blueprint(api_bp)


@app.route('/')
def index():
    """主页面"""
    return render_template('index.html')


@app.route('/<path:filename>')
def serve_static(filename):
    """服务前端静态文件"""
    return send_from_directory(os.path.join(BASE_DIR, 'frontend'), filename)


def simulation_loop():
    """仿真循环"""
    last_time = time.time()
    while True:
        current_time = time.time()
        dt = current_time - last_time
        last_time = current_time

        # 更新仿真
        engine.update(dt)

        # 广播状态
        socketio.emit('state', engine.get_state())

        # 30 FPS
        socketio.sleep(1/30)


if __name__ == '__main__':
    # 启动仿真循环
    socketio.start_background_task(simulation_loop)

    # 启动服务器
    socketio.run(app, host='0.0.0.0', port=5001, debug=True)
