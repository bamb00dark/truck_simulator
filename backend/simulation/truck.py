import math
from enum import Enum


class TruckState(Enum):
    IDLE = "idle"                    # 待命/空闲
    TO_LOADING = "to_loading"        # 前往装载点
    WAITING_TO_LOAD = "waiting_to_load"   # 等待装载
    LOADING = "loading"              # 装载中
    TO_UNLOADING = "to_unloading"    # 前往卸料点
    WAITING_TO_UNLOAD = "waiting_to_unload" # 等待卸载
    UNLOADING = "unloading"          # 卸料中
    TO_PARKING = "to_parking"       # 前往停车场


class Truck:
    """矿卡模型"""

    def __init__(self, truck_id: int, x: float, y: float,
                 max_speed: float = 80, acceleration: float = 30,
                 deceleration: float = 50, turn_speed: float = 2.0,
                 max_load: float = 100, load_time: float = 5.0,
                 unload_time: float = 3.0):
        self.id = truck_id
        self.x = x
        self.y = y
        self.angle = 0  # 行驶方向（弧度）
        self.speed = 0  # 当前速度
        self.max_speed = max_speed  # 最大速度
        self.acceleration = acceleration  # 加速度
        self.deceleration = deceleration  # 减速度
        self.turn_speed = turn_speed  # 转向速度

        self.state = TruckState.IDLE
        self.load = 0  # 当前载重
        self.max_load = max_load  # 最大载重

        # 装载/卸料时间（秒）
        self.load_time = load_time
        self.unload_time = unload_time
        self.load_progress = 0
        self.unload_progress = 0
        self.is_being_serviced = False  # 是否正在被服务（装载/卸料）

        # 任务相关
        self.target_station = None
        self.path = []  # 路径点列表
        self.path_index = 0
        self.task_start_x = x  # 任务起点坐标
        self.task_start_y = y

        # 统计
        self.total_distance = 0
        self.total_trips = 0

        # 等待时间跟踪（秒）
        self.wait_time = 0  # 在站点等待装载的时间

    def set_target(self, station, path):
        """设置目标站点和路径"""
        self.target_station = station
        self.path = path
        self.path_index = 0
        if station is None:
            self.state = TruckState.TO_PARKING
        elif station.is_loading:
            self.state = TruckState.TO_LOADING
        else:
            self.state = TruckState.TO_UNLOADING

    def update(self, dt: float):
        """更新矿卡状态"""
        if self.state == TruckState.IDLE:
            return

        elif self.state == TruckState.TO_LOADING or self.state == TruckState.TO_UNLOADING or self.state == TruckState.TO_PARKING:
            self._move_to_target(dt)

        elif self.state == TruckState.LOADING:
            self._update_loading(dt)

        elif self.state == TruckState.UNLOADING:
            self._update_unloading(dt)

    def _move_to_target(self, dt: float):
        """移动到目标点"""
        if not self.path:
            # 没有路径，停在原地等待
            self.speed = 0
            return

        if self.path_index >= len(self.path):
            if self.state == TruckState.TO_LOADING:
                self.state = TruckState.LOADING
                self.load_progress = 0
            elif self.state == TruckState.TO_PARKING:
                # 到达停车场，设为空闲
                self.state = TruckState.IDLE
            else:
                self.state = TruckState.UNLOADING
                self.unload_progress = 0
            return

        # 获取当前目标路径点
        target = self.path[self.path_index]
        dx = target[0] - self.x
        dy = target[1] - self.y
        distance = math.sqrt(dx * dx + dy * dy)

        if distance < 8:  # 到达路径点
            self.path_index += 1
            return

        # 计算目标角度
        target_angle = math.atan2(dy, dx)

        # 平滑转向
        angle_diff = target_angle - self.angle
        while angle_diff > math.pi:
            angle_diff -= 2 * math.pi
        while angle_diff < -math.pi:
            angle_diff += 2 * math.pi

        self.angle += angle_diff * self.turn_speed * dt
        # 保持角度在 -pi 到 pi 之间
        while self.angle > math.pi:
            self.angle -= 2 * math.pi
        while self.angle < -math.pi:
            self.angle += 2 * math.pi

        # 加速/减速
        if abs(angle_diff) > 0.3:
            # 转弯时减速
            target_speed = self.max_speed * 0.5
        else:
            target_speed = self.max_speed

        if self.speed < target_speed:
            self.speed += self.acceleration * dt
        else:
            self.speed -= self.deceleration * dt

        self.speed = max(0, min(self.speed, target_speed))

        # 移动
        move_distance = self.speed * dt
        self.x += math.cos(self.angle) * move_distance
        self.y += math.sin(self.angle) * move_distance
        self.total_distance += move_distance

    def _update_loading(self, dt: float):
        """更新装载进度"""
        if not self.is_being_serviced:
            # 等待被服务，不增加装载进度，但跟踪等待时间
            self.wait_time += dt
            return
        self.load_progress += dt
        self.wait_time = 0  # 开始装载后重置等待时间
        if self.load_progress >= self.load_time:
            self.load = self.max_load
            self.load_progress = 0
            self.is_being_serviced = False
            self.state = TruckState.IDLE  # 临时设为空闲，等待调度器分配卸料任务

    def _update_unloading(self, dt: float):
        """更新卸料进度"""
        self.unload_progress += dt
        if self.unload_progress >= self.unload_time:
            self.load = 0
            self.unload_progress = 0
            self.state = TruckState.IDLE  # 卸料完成，设为空闲等待重新分配

    def to_dict(self):
        """转换为字典用于序列化"""
        # 路径信息（全部显示）
        path_info = []
        if self.path:
            path_info = [(round(p[0], 0), round(p[1], 0)) for p in self.path]

        return {
            "id": self.id,
            "x": round(self.x, 0),
            "y": round(self.y, 0),
            "angle": self.angle,
            "speed": self.speed,
            "state": self.state.value,
            "load": self.load,
            "max_load": self.max_load,
            "load_progress": self.load_progress if self.state == TruckState.LOADING else 0,
            "unload_progress": self.unload_progress if self.state == TruckState.UNLOADING else 0,
            "is_being_serviced": self.is_being_serviced,
            "wait_time": round(self.wait_time, 1),
            "target_id": self.target_station.id if self.target_station else None,
            "task_start_x": round(self.task_start_x, 0),
            "task_start_y": round(self.task_start_y, 0),
            "task_end_x": round(self.target_station.x, 0) if self.target_station else None,
            "task_end_y": round(self.target_station.y, 0) if self.target_station else None,
            "path_index": self.path_index,
            "path": path_info,
            "total_distance": self.total_distance,
            "total_trips": self.total_trips
        }
