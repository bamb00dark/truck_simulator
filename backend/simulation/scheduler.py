import math
from .truck import Truck, TruckState
from .station import Station


class Scheduler:
    """调度器 - 队列优化策略"""

    def __init__(self, road_network):
        self.road_network = road_network
        self.loading_stations = []
        self.unloading_stations = []
        # 记录已分配到各站点但矿卡还在路上的数量
        self.assigned_counts = {}  # station_id -> count
        # 停车场位置
        self.parking_x = 0
        self.parking_y = 0
        self.stop_mode = False

    def set_stations(self, loading_stations, unloading_stations):
        """设置站点列表"""
        self.loading_stations = loading_stations
        self.unloading_stations = unloading_stations
        # 初始化各站点计数
        for station in loading_stations:
            self.assigned_counts[station.id] = 0

    def set_parking(self, x, y):
        """设置停车场位置"""
        self.parking_x = x
        self.parking_y = y

    def set_stop_mode(self, stop: bool):
        """设置结束模式"""
        self.stop_mode = stop

    def truck_arrived(self, station_id: int):
        """矿卡到达装载站，减少预估计数"""
        if station_id in self.assigned_counts:
            self.assigned_counts[station_id] = max(0, self.assigned_counts[station_id] - 1)

    def assign_parking_task(self, truck: Truck):
        """分配返回停车场的任务"""
        if truck.state != TruckState.IDLE:
            return

        # 规划路径到停车场
        path_to_parking = self.road_network.find_path(truck.x, truck.y, self.parking_x, self.parking_y)
        # 如果路径为空，使用直接路径
        if not path_to_parking:
            path_to_parking = [(self.parking_x, self.parking_y)]

        truck.target_station = None
        truck.path = path_to_parking
        truck.path_index = 0
        truck.target_after_load = None
        truck.path_after_load = None
        # 保存任务起点坐标
        truck.task_start_x = truck.x
        truck.task_start_y = truck.y
        # 前往停车场
        truck.state = TruckState.TO_PARKING

    def assign_task(self, truck: Truck):
        """为矿卡分配任务 - 队列优化策略"""
        if truck.state != TruckState.IDLE:
            return

        # 找到队列最短的装载站
        best_station = None
        min_queue = float('inf')

        for station in self.loading_stations:
            # 预估队列长度 = 实际队列长度 + 已分配但未到达的矿卡数
            queue_len = station.get_queue_length() + self.assigned_counts.get(station.id, 0)
            # 考虑距离因素
            dx = station.x - truck.x
            dy = station.y - truck.y
            distance = (dx * dx + dy * dy) ** 0.5
            # 综合评分：队列长度 * 100 + 距离
            score = queue_len * 100 + distance
            if score < min_queue:
                min_queue = score
                best_station = station

        if best_station is None:
            return

        # 找到最近的卸料站
        best_unload = min(self.unloading_stations,
                         key=lambda s: ((s.x - best_station.x) ** 2 + (s.y - best_station.y) ** 2) ** 0.5)

        # 规划路径：当前位置 -> 装载站 -> 卸料站
        path_to_load = self.road_network.find_path(truck.x, truck.y, best_station.x, best_station.y)
        path_to_unload = self.road_network.find_path(best_station.x, best_station.y,
                                                       best_unload.x, best_unload.y)

        # 确保路径不为空
        if not path_to_load:
            path_to_load = [(best_station.x, best_station.y)]
        if not path_to_unload:
            path_to_unload = [(best_unload.x, best_unload.y)]

        # 设置第一段任务
        truck.set_target(best_station, path_to_load)
        truck.target_after_load = best_unload
        truck.path_after_load = path_to_unload
        # 直接转向路径第一个点
        if path_to_load:
            first_point = path_to_load[0]
            dx = first_point[0] - truck.x
            dy = first_point[1] - truck.y
            truck.angle = math.atan2(dy, dx)
        # 保存任务起点坐标
        truck.task_start_x = truck.x
        truck.task_start_y = truck.y
        # 增加预估计数
        self.assigned_counts[best_station.id] = self.assigned_counts.get(best_station.id, 0) + 1

    def update(self, trucks):
        """更新调度"""
        # 检查卸载完毕的矿卡，重新分配任务
        for truck in trucks:
            # 如果矿卡已经有目标（正在前往卸料），不重新分配
            if hasattr(truck, 'target_after_load') and truck.target_after_load and truck.state == TruckState.IDLE:
                # 刚完成装载，等待主循环处理前往卸料
                continue
            if truck.state == TruckState.IDLE:
                if self.stop_mode:
                    # 结束模式下，检查矿卡是否已到达停车场
                    # 如果已经在停车场附近，不再分配任务
                    dx = truck.x - self.parking_x
                    dy = truck.y - self.parking_y
                    dist = math.sqrt(dx * dx + dy * dy)
                    if dist > 10:  # 距离停车场超过10像素才分配任务
                        self.assign_parking_task(truck)
                    # 否则保持IDLE状态，不再分配
                else:
                    self.assign_task(truck)
