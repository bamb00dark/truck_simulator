from flask import Blueprint, jsonify, request
from flask_socketio import emit
from backend import database

api_bp = Blueprint('api', __name__, url_prefix='/api')


def init_routes(socketio, engine):
    """初始化路由"""

    # ========== 配置方案管理 ==========

    @api_bp.route('/schemes', methods=['GET'])
    def get_schemes():
        """获取配置方案列表"""
        schemes = database.get_schemes()
        return jsonify(schemes)

    @api_bp.route('/schemes', methods=['POST'])
    def create_scheme():
        """创建配置方案"""
        data = request.get_json() or {}
        name = data.get('name', '新配置')

        scheme_id = database.create_scheme(name)

        return jsonify({'id': scheme_id, 'name': name})

    @api_bp.route('/schemes/<int:scheme_id>', methods=['GET'])
    def get_scheme(scheme_id):
        """获取配置方案完整配置"""
        scheme = database.get_scheme(scheme_id)
        if not scheme:
            return jsonify({'error': '方案不存在'}), 404

        config = database.get_full_config(scheme_id)
        return jsonify({**scheme, **config})

    @api_bp.route('/schemes/<int:scheme_id>', methods=['DELETE'])
    def delete_scheme(scheme_id):
        """删除配置方案"""
        success = database.delete_scheme(scheme_id)
        return jsonify({'success': success})

    @api_bp.route('/schemes/<int:scheme_id>/load', methods=['POST'])
    def load_scheme(scheme_id):
        """加载配置到仿真引擎"""
        scheme = database.get_scheme(scheme_id)
        if not scheme:
            return jsonify({'error': '方案不存在'}), 404

        config = database.get_full_config(scheme_id)
        engine.load_from_db(config)
        database.set_active_scheme(scheme_id)

        return jsonify({'success': True})

    # ========== 车辆配置 ==========

    @api_bp.route('/schemes/<int:scheme_id>/truck-config', methods=['GET'])
    def get_truck_config(scheme_id):
        """获取车辆配置"""
        config = database.get_truck_config(scheme_id)
        if not config:
            return jsonify({'error': '配置不存在'}), 404
        return jsonify(config)

    @api_bp.route('/schemes/<int:scheme_id>/truck-config', methods=['PUT'])
    def update_truck_config(scheme_id):
        """更新车辆配置"""
        data = request.get_json()
        success = database.update_truck_config(scheme_id, data)
        return jsonify({'success': success})

    # ========== 装载站 ==========

    @api_bp.route('/schemes/<int:scheme_id>/stations/loading', methods=['GET'])
    def get_loading_stations(scheme_id):
        """获取装载站列表"""
        stations = database.get_loading_stations(scheme_id)
        return jsonify(stations)

    @api_bp.route('/schemes/<int:scheme_id>/stations/loading', methods=['POST'])
    def add_loading_station(scheme_id):
        """添加装载站"""
        data = request.get_json()
        station_id = database.add_loading_station(scheme_id, data)
        return jsonify({'id': station_id})

    @api_bp.route('/schemes/<int:scheme_id>/stations/loading/<int:station_id>', methods=['PUT'])
    def update_loading_station(scheme_id, station_id):
        """更新装载站"""
        data = request.get_json()
        success = database.update_loading_station(station_id, data)
        return jsonify({'success': success})

    @api_bp.route('/schemes/<int:scheme_id>/stations/loading/<int:station_id>', methods=['DELETE'])
    def delete_loading_station(scheme_id, station_id):
        """删除装载站"""
        success = database.delete_loading_station(station_id)
        return jsonify({'success': success})

    # ========== 卸载站 ==========

    @api_bp.route('/schemes/<int:scheme_id>/stations/unloading', methods=['GET'])
    def get_unloading_stations(scheme_id):
        """获取卸载站列表"""
        stations = database.get_unloading_stations(scheme_id)
        return jsonify(stations)

    @api_bp.route('/schemes/<int:scheme_id>/stations/unloading', methods=['POST'])
    def add_unloading_station(scheme_id):
        """添加卸载站"""
        data = request.get_json()
        station_id = database.add_unloading_station(scheme_id, data)
        return jsonify({'id': station_id})

    @api_bp.route('/schemes/<int:scheme_id>/stations/unloading/<int:station_id>', methods=['PUT'])
    def update_unloading_station(scheme_id, station_id):
        """更新卸载站"""
        data = request.get_json()
        success = database.update_unloading_station(station_id, data)
        return jsonify({'success': success})

    @api_bp.route('/schemes/<int:scheme_id>/stations/unloading/<int:station_id>', methods=['DELETE'])
    def delete_unloading_station(scheme_id, station_id):
        """删除卸载站"""
        success = database.delete_unloading_station(station_id)
        return jsonify({'success': success})

    # ========== 站点显示顺序 ==========

    @api_bp.route('/schemes/<int:scheme_id>/station-order', methods=['GET'])
    def get_station_order(scheme_id):
        """获取站点显示顺序"""
        order = database.get_station_order(scheme_id)
        return jsonify(order)

    @api_bp.route('/schemes/<int:scheme_id>/station-order', methods=['PUT'])
    def update_station_order(scheme_id):
        """更新站点显示顺序"""
        data = request.get_json()
        success = database.update_station_order(scheme_id, data)
        return jsonify({'success': success})

    # ========== 道路网络 ==========

    @api_bp.route('/schemes/<int:scheme_id>/road-network', methods=['GET'])
    def get_road_network(scheme_id):
        """获取道路网络"""
        network = database.get_road_network(scheme_id)
        return jsonify(network)

    @api_bp.route('/schemes/<int:scheme_id>/road-network', methods=['PUT'])
    def update_road_network(scheme_id):
        """更新道路网络"""
        data = request.get_json()
        database.update_road_network(scheme_id, data)
        return jsonify({'success': True})

    @api_bp.route('/schemes/<int:scheme_id>/road-nodes', methods=['POST'])
    def add_road_node(scheme_id):
        """添加道路节点"""
        data = request.get_json()
        node_id = database.add_road_node(scheme_id, data.get('x', 0), data.get('y', 0))
        return jsonify({'id': node_id})

    @api_bp.route('/schemes/<int:scheme_id>/road-nodes/<path:node_id>', methods=['DELETE'])
    def delete_road_node(scheme_id, node_id):
        """删除道路节点"""
        try:
            node_id = int(node_id)
        except ValueError:
            return jsonify({'success': False, 'error': 'Invalid node_id'})
        success = database.delete_road_node(scheme_id, node_id)
        return jsonify({'success': success})

    @api_bp.route('/schemes/<int:scheme_id>/road-edges', methods=['POST'])
    def add_road_edge(scheme_id):
        """添加道路边"""
        data = request.get_json()
        success = database.add_road_edge(scheme_id, data.get('node_from'), data.get('node_to'))
        return jsonify({'success': success})

    @api_bp.route('/schemes/<int:scheme_id>/road-edges', methods=['DELETE'])
    def delete_road_edge(scheme_id):
        """删除道路边"""
        data = request.get_json()
        success = database.delete_road_edge(scheme_id, data.get('node_from'), data.get('node_to'))
        return jsonify({'success': success})

    # ========== 停车场 ==========

    @api_bp.route('/schemes/<int:scheme_id>/parking', methods=['GET'])
    def get_parking(scheme_id):
        """获取停车场配置"""
        parking = database.get_parking(scheme_id)
        return jsonify(parking)

    @api_bp.route('/schemes/<int:scheme_id>/parking', methods=['PUT'])
    def update_parking(scheme_id):
        """更新停车场配置"""
        data = request.get_json()
        success = database.update_parking(scheme_id, data)
        return jsonify({'success': success})

    # ========== 批量更新 ==========

    @api_bp.route('/schemes/<int:scheme_id>/batch-update', methods=['POST'])
    def batch_update(scheme_id):
        """批量更新所有配置（道路网络、站点、停车场）"""
        data = request.get_json()
        import sys
        sys.stderr.write(f'[batch_update API] Received data: {data}\n')
        database.batch_update_all(scheme_id, data)
        return jsonify({'success': True})

    # ========== 原有 API ==========

    @api_bp.route('/state')
    def get_state():
        """获取仿真状态"""
        return jsonify(engine.get_state())

    @api_bp.route('/stats')
    def get_stats():
        """获取统计信息"""
        return jsonify(engine.get_stats())

    @api_bp.route('/control', methods=['POST'])
    def control():
        """控制仿真"""
        data = request.get_json()
        action = data.get('action')

        if action == 'start':
            engine.start()
        elif action == 'pause':
            engine.pause()
        elif action == 'resume':
            engine.resume()
        elif action == 'reset':
            engine.reset()
        elif action == 'speed':
            speed = data.get('speed', 1.0)
            engine.set_speed(speed)
        elif action == 'set_truck_count':
            truck_count = data.get('truck_count', 15)
            engine.set_truck_count(truck_count)
        elif action == 'stop':
            engine.set_stop_mode(True)

        return jsonify({"success": True, "state": engine.running})

    # SocketIO 事件
    @socketio.on('connect')
    def handle_connect():
        emit('state', engine.get_state())

    @socketio.on('request_state')
    def handle_request_state():
        emit('state', engine.get_state())

    @socketio.on('control')
    def handle_control(data):
        action = data.get('action')
        if action == 'start':
            engine.start()
        elif action == 'pause':
            engine.pause()
        elif action == 'resume':
            engine.resume()
        elif action == 'reset':
            engine.reset()
        elif action == 'speed':
            speed = data.get('speed', 1.0)
            engine.set_speed(speed)
        elif action == 'set_truck_count':
            truck_count = data.get('truck_count', 15)
            engine.set_truck_count(truck_count)
        elif action == 'stop':
            engine.set_stop_mode(True)
        emit('state', engine.get_state())

    return api_bp
