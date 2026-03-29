import math
from .truck import Truck, TruckState
from .station import Station
from .road import RoadNetwork
from .scheduler import Scheduler


class SimulationEngine:
    """仿真引擎"""

    def __init__(self, config=None):
        # 从数据库加载活动方案配置
        from backend import database

        # 尝试加载活动方案
        active_config = None
        schemes = database.get_schemes()
        for scheme in schemes:
            if scheme.get('is_active'):
                active_config = database.get_full_config(scheme['id'])
                break

        # 如果没有活动方案，加载方案1作为默认
        if not active_config:
            active_config = database.get_full_config(1)

        self.road_network = None
        self.trucks = []
        self.loading_stations = []
        self.unloading_stations = []
        self.scheduler = None

        self.running = False
        self.speed = 1.0  # 时间倍率
        self.last_update = None
        self.truck_count = 0
        self.stop_mode = False  # 结束模式
        self.current_config = active_config

        self._init_world_from_dict(active_config)

    def _init_world(self):
        """初始化矿场世界"""
        config = self.config
        truck_config = config.get_truck_config()

        # 从配置加载停车场位置
        parking_config = config.get_parking()
        self.parking_x = parking_config['x']
        self.parking_y = parking_config['y']

        # 从配置加载道路网络
        road_network_config = config.get_road_network()
        nodes_config = road_network_config.get('nodes', [])
        edges_config = road_network_config.get('edges', [])

        for node in nodes_config:
            self.road_network.add_node(node['id'], node['x'], node['y'])

        for edge in edges_config:
            self.road_network.add_edge(edge[0], edge[1])

        # 从配置加载装载站
        loading_stations_config = config.get_loading_stations()
        for station_cfg in loading_stations_config:
            station = Station(
                station_id=station_cfg['id'],
                x=station_cfg['x'],
                y=station_cfg['y'],
                is_loading=True,
                name=station_cfg.get('name', f"装载站 {station_cfg['id']}"),
                service_rate=station_cfg.get('service_rate', 1.0),
                queue_limit=station_cfg.get('queue_limit', 5),
                display_order=station_cfg.get('display_order', 0)
            )
            self.loading_stations.append(station)

        # 从配置加载卸料站
        unloading_stations_config = config.get_unloading_stations()
        for station_cfg in unloading_stations_config:
            station = Station(
                station_id=station_cfg['id'],
                x=station_cfg['x'],
                y=station_cfg['y'],
                is_loading=False,
                name=station_cfg.get('name', f"卸料站 {station_cfg['id']}"),
                service_rate=station_cfg.get('service_rate', 1.0),
                queue_limit=station_cfg.get('queue_limit', 5),
                display_order=station_cfg.get('display_order', 0)
            )
            self.unloading_stations.append(station)

        # 从配置加载矿卡
        truck_count = self.truck_count
        for i in range(truck_count):
            # 分布在停车场
            x = self.parking_x + (i % 5 - 2) * 25
            y = self.parking_y + (i // 5) * 20
            self.trucks.append(Truck(
                i, x, y,
                max_speed=truck_config.get('max_speed', 80),
                acceleration=truck_config.get('acceleration', 30),
                deceleration=truck_config.get('deceleration', 50),
                turn_speed=truck_config.get('turn_speed', 2.0),
                max_load=truck_config.get('max_load', 100),
                load_time=truck_config.get('load_time', 5.0),
                unload_time=truck_config.get('unload_time', 3.0)
            ))

        # 设置调度器站点和停车场
        self.scheduler.set_stations(self.loading_stations, self.unloading_stations)
        self.scheduler.set_parking(self.parking_x, self.parking_y)

    def start(self):
        """开始仿真"""
        self.running = True
        # 为所有空闲矿卡分配任务
        for truck in self.trucks:
            if truck.state == TruckState.IDLE:
                self.scheduler.assign_task(truck)

    def resume(self):
        """继续仿真（不重新分配任务）"""
        self.running = True

    def pause(self):
        """暂停仿真"""
        self.running = False

    def reset(self):
        """重置仿真"""
        self.running = False
        self.stop_mode = False
        self.speed = 1.0  # 重置速度
        self.trucks = []
        self.loading_stations = []
        self.unloading_stations = []

        # 如果有数据库配置，使用数据库配置重置；否则使用默认 config.json
        if self.current_config:
            self._init_world_from_dict(self.current_config)
        else:
            self._init_world()

    def set_speed(self, speed: float):
        """设置仿真速度"""
        self.speed = max(0.1, min(5.0, speed))

    def set_stop_mode(self, stop: bool):
        """设置结束模式"""
        self.stop_mode = stop
        self.scheduler.set_stop_mode(stop)

    def set_truck_count(self, count: int):
        """设置矿卡数量"""
        if count < 1:
            count = 1
        elif count > 50:
            count = 50
        self.truck_count = count
        # 重新初始化矿卡
        self.trucks = []
        for i in range(count):
            x = self.parking_x + (i % 5 - 2) * 25
            y = self.parking_y + (i // 5) * 20
            self.trucks.append(Truck(i, x, y))

    def load_from_db(self, config: dict):
        """从数据库配置加载"""
        self.running = False
        self.stop_mode = False
        self.speed = 1.0
        self.trucks = []
        self.loading_stations = []
        self.unloading_stations = []
        self.road_network = None
        self.current_config = config  # 记住当前使用的数据库配置

        self._init_world_from_dict(config)

    def _init_world_from_dict(self, config: dict):
        """从字典配置初始化世界"""
        truck_config = config.get('truck', {})

        # 停车场
        parking = config.get('parking', {'x': 600, 'y': 760})
        self.parking_x = parking.get('x', 600)
        self.parking_y = parking.get('y', 760)

        # 道路网络
        world_config = config.get('world', {'width': 1200, 'height': 800})
        self.road_network = RoadNetwork(width=world_config['width'], height=world_config['height'])

        road_network = config.get('road_network', {})
        nodes = road_network.get('nodes', [])
        edges = road_network.get('edges', [])

        # 处理节点数据：数据库返回的是 [{'id': x, 'x': y, 'y': z}, ...]
        # 需要提取坐标并重新分配从0开始的ID
        node_id_map = {}
        for i, node in enumerate(nodes):
            node_id_map[node['id']] = i
            x = node.get('x', 0)
            y = node.get('y', 0)
            self.road_network.add_node(i, x, y)

        # 处理边：使用映射后的ID
        for edge in edges:
            self.road_network.add_edge(edge[0], edge[1])

        # 装载站
        for station_cfg in config.get('loading_stations', []):
            # 使用数据库的 id 作为 station_id（不是 station_id 字段）
            station = Station(
                station_id=station_cfg.get('id', 0),
                x=station_cfg['x'],
                y=station_cfg['y'],
                is_loading=True,
                name=station_cfg.get('name', '装载站'),
                service_rate=station_cfg.get('service_rate', 1.0),
                queue_limit=station_cfg.get('queue_limit', 5),
                display_order=station_cfg.get('display_order', 0)
            )
            self.loading_stations.append(station)

        # 卸载站
        for station_cfg in config.get('unloading_stations', []):
            station = Station(
                station_id=station_cfg.get('id', 100),
                x=station_cfg['x'],
                y=station_cfg['y'],
                is_loading=False,
                name=station_cfg.get('name', '卸载站'),
                service_rate=station_cfg.get('service_rate', 1.0),
                queue_limit=station_cfg.get('queue_limit', 5),
                display_order=station_cfg.get('display_order', 0)
            )
            self.unloading_stations.append(station)

        # 将站点和停车场添加到道路网络
        # 使用负数ID区分普通道路节点（正整数）
        # 装载站: -1, -2, -3, ...
        for i, station in enumerate(self.loading_stations):
            node_id = -(i + 1)
            self.road_network.add_node(node_id, station.x, station.y)

        # 卸载站: -101, -102, ...
        for i, station in enumerate(self.unloading_stations):
            node_id = -(100 + i + 1)
            self.road_network.add_node(node_id, station.x, station.y)

        # 停车场: -999
        self.road_network.add_node(-999, self.parking_x, self.parking_y)

        # 重新处理边（处理包含站点负数ID的边，此时节点已存在）
        for edge in edges:
            self.road_network.add_edge(edge[0], edge[1])

        # 自动连接站点到最近的道路节点（仅当没有用户自定义连接时）
        # 装载站
        for i, station in enumerate(self.loading_stations):
            node_id = -(i + 1)
            nearest = self.road_network._find_nearest_node(station.x, station.y)
            if nearest and nearest.id >= 0:
                # 检查是否已经有用户添加的连接
                has_connection = any(
                    neighbor == nearest.id
                    for neighbor, _ in self.road_network.nodes[node_id].connections
                )
                if not has_connection:
                    self.road_network.add_edge(node_id, nearest.id)

        # 卸载站
        for i, station in enumerate(self.unloading_stations):
            node_id = -(100 + i + 1)
            nearest = self.road_network._find_nearest_node(station.x, station.y)
            if nearest and nearest.id >= 0:
                has_connection = any(
                    neighbor == nearest.id
                    for neighbor, _ in self.road_network.nodes[node_id].connections
                )
                if not has_connection:
                    self.road_network.add_edge(node_id, nearest.id)

        # 停车场
        nearest = self.road_network._find_nearest_node(self.parking_x, self.parking_y)
        if nearest and nearest.id >= 0:
            has_connection = any(
                neighbor == nearest.id
                for neighbor, _ in self.road_network.nodes[-999].connections
            )
            if not has_connection:
                self.road_network.add_edge(-999, nearest.id)

        # 矿卡
        self.truck_count = truck_config.get('count', 15)
        for i in range(self.truck_count):
            x = self.parking_x + (i % 5 - 2) * 25
            y = self.parking_y + (i // 5) * 20
            self.trucks.append(Truck(
                i, x, y,
                max_speed=truck_config.get('max_speed', 80),
                acceleration=truck_config.get('acceleration', 30),
                deceleration=truck_config.get('deceleration', 50),
                turn_speed=truck_config.get('turn_speed', 2.0),
                max_load=truck_config.get('max_load', 100),
                load_time=truck_config.get('load_time', 5.0),
                unload_time=truck_config.get('unload_time', 3.0)
            ))

        # 调度器
        self.scheduler = Scheduler(self.road_network)
        self.scheduler.set_stations(self.loading_stations, self.unloading_stations)
        self.scheduler.set_parking(self.parking_x, self.parking_y)

    def update(self, dt: float):
        """更新仿真"""
        if not self.running:
            return

        dt = dt * self.speed

        # 更新矿卡
        for truck in self.trucks:
            old_state = truck.state

            truck.update(dt)

            # 检查到达装载站 (TO_LOADING -> LOADING)
            if old_state == TruckState.TO_LOADING and truck.state == TruckState.LOADING:
                # 矿卡到达装载站，减少预估计数
                if truck.target_station and truck.target_station.is_loading:
                    self.scheduler.truck_arrived(truck.target_station.id)
                    truck.target_station.add_to_queue(truck.id)
                    if truck.target_station.start_service(truck.id):
                        # 电铲可用，开始装载
                        truck.load_progress = 0
                        truck.wait_time = 0
                        truck.is_being_serviced = True
                    else:
                        # 电铲不可用，矿卡进入等待装载状态
                        truck.state = TruckState.WAITING_TO_LOAD
                        truck.wait_time = 0
                        truck.is_being_serviced = False

            # 检查到达卸料站 (TO_UNLOADING -> UNLOADING)
            if old_state == TruckState.TO_UNLOADING and truck.state == TruckState.UNLOADING:
                # 检查破碎站是否可用
                if truck.target_station and not truck.target_station.is_loading:
                    # 矿卡到达卸料站，加入队列
                    truck.target_station.add_to_queue(truck.id)
                    if truck.target_station.start_service(truck.id):
                        # 破碎站可用，开始卸料
                        truck.unload_progress = 0
                    else:
                        # 破碎站不可用，矿卡进入等待卸载状态
                        truck.state = TruckState.WAITING_TO_UNLOAD

            # 检查装载完成 (LOADING -> IDLE)
            if old_state == TruckState.LOADING and truck.state == TruckState.IDLE:
                if truck.load > 0:
                    # 装载完成，从装载站队列移除
                    if truck.target_station and truck.target_station.is_loading:
                        truck.target_station.remove_from_queue(truck.id)
                        # 通知站点服务完成，让队列中的下一辆矿卡开始
                        next_truck = truck.target_station.finish_service()
                        if next_truck is not None:
                            # 通知下一辆矿卡开始服务
                            for t in self.trucks:
                                if t.id == next_truck:
                                    # 找到在队列中等待的矿卡，开始装载
                                    t.state = TruckState.LOADING
                                    t.load_progress = 0
                                    t.is_being_serviced = True
                                    break
                    # 前往卸料站
                    if hasattr(truck, 'target_after_load') and truck.target_after_load:
                        # 重新规划路径，从矿卡当前位置到卸料站
                        unload_station = truck.target_after_load
                        new_path = self.road_network.find_path(
                            truck.x, truck.y,
                            unload_station.x, unload_station.y
                        )
                        # 如果新路径为空，使用预存的路径
                        if not new_path:
                            new_path = truck.path_after_load
                        # 如果预存路径也为空，强制重新规划（使用站点坐标）
                        if not new_path:
                            new_path = self.road_network.find_path(
                                unload_station.x, unload_station.y,
                                unload_station.x, unload_station.y
                            )
                            # 还是为空就直接用目标点
                            if not new_path:
                                new_path = [(unload_station.x, unload_station.y)]

                        truck.target_station = unload_station
                        truck.path = new_path
                        truck.path_index = 0
                        # 直接转向路径第一个点
                        if new_path:
                            first_point = new_path[0]
                            dx = first_point[0] - truck.x
                            dy = first_point[1] - truck.y
                            truck.angle = math.atan2(dy, dx)
                        truck.state = TruckState.TO_UNLOADING

            # 检查卸料完成 (UNLOADING -> IDLE)
            if old_state == TruckState.UNLOADING and truck.state == TruckState.IDLE:
                truck.total_trips += 1
                # 通知站点服务完成，让队列中的下一辆矿卡开始
                if truck.target_station and not truck.target_station.is_loading:
                    next_truck = truck.target_station.finish_service()
                    if next_truck is not None:
                        # 找到在队列中等待的矿卡，开始卸料
                        for t in self.trucks:
                            if t.id == next_truck:
                                t.state = TruckState.UNLOADING
                                t.unload_progress = 0
                                break
                # 重新分配任务
                if self.stop_mode:
                    self.scheduler.assign_parking_task(truck)
                else:
                    self.scheduler.assign_task(truck)

        # 更新调度器
        self.scheduler.update(self.trucks)

        # 检查是否有矿卡等待过久未装载
        self._check_stuck_trucks()

        # 检查等待装载/卸载的矿卡，站点可用时开始服务
        for truck in self.trucks:
            # 等待装载
            if truck.state == TruckState.WAITING_TO_LOAD:
                station = truck.target_station
                if station and station.is_loading and station.is_available():
                    station.start_service(truck.id)
                    truck.state = TruckState.LOADING
                    truck.load_progress = 0
                    truck.is_being_serviced = True
                    truck.wait_time = 0
            # 等待卸载
            elif truck.state == TruckState.WAITING_TO_UNLOAD:
                station = truck.target_station
                if station and not station.is_loading and station.is_available():
                    station.start_service(truck.id)
                    truck.state = TruckState.UNLOADING
                    truck.unload_progress = 0

    def get_state(self):
        """获取仿真状态"""
        # 按 display_order 排序返回站点
        loading_sorted = sorted(self.loading_stations, key=lambda s: s.display_order)
        unloading_sorted = sorted(self.unloading_stations, key=lambda s: s.display_order)

        return {
            "running": self.running,
            "speed": self.speed,
            "stop_mode": self.stop_mode,
            "trucks": [t.to_dict() for t in self.trucks],
            "loading_stations": [s.to_dict() for s in loading_sorted],
            "unloading_stations": [s.to_dict() for s in unloading_sorted],
            "parking": {"x": self.parking_x, "y": self.parking_y},
            "road_edges": list(self.road_network.get_edges()),
            "road_nodes": {k: {"x": v.x, "y": v.y} for k, v in self.road_network.nodes.items()}
        }

    def get_stats(self):
        """获取统计信息"""
        total_distance = sum(t.total_distance for t in self.trucks)
        total_trips = sum(t.total_trips for t in self.trucks)
        avg_speed = sum(t.speed for t in self.trucks) / len(self.trucks) if self.trucks else 0

        return {
            "total_trucks": len(self.trucks),
            "total_distance": round(total_distance, 1),
            "total_trips": total_trips,
            "avg_speed": round(avg_speed, 1),
            "loading_queue_lengths": [s.get_queue_length() for s in self.loading_stations]
        }

    def _check_stuck_trucks(self):
        """检查并修复等待过久的矿卡"""
        wait_threshold = 30.0  # 等待超过30秒视为异常

        for truck in self.trucks:
            if truck.state == TruckState.LOADING and not truck.is_being_serviced:
                # 矿卡在装载状态但未被服务，说明在等待
                if truck.target_station and truck.target_station.is_loading:
                    # 检查站点当前服务的矿卡
                    if truck.target_station.processing_truck_id != truck.id:
                        if truck.wait_time > wait_threshold:
                            # 等待过久，强制重新开始服务
                            print(f"警告: 矿卡 {truck.id} 在站点 {truck.target_station.name} 等待过久，强制开始装载")
                            truck.target_station.processing_truck_id = truck.id
                            truck.is_being_serviced = True
                            truck.wait_time = 0
