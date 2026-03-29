from enum import Enum


class StationType(Enum):
    LOADING = "loading"    # 装载站（电铲）
    UNLOADING = "unloading"  # 卸料站（破碎站）


class Station:
    """装载/卸料站模型"""

    def __init__(self, station_id: int, x: float, y: float, is_loading: bool,
                 name: str = None, service_rate: float = 1.0, queue_limit: int = 5,
                 display_order: int = 0):
        self.id = station_id
        self.x = x
        self.y = y
        self.is_loading = is_loading
        self.name = name or (f"装载站 {station_id}" if is_loading else f"卸料站 {station_id}")

        # 队列管理
        self.queue = []  # 等待服务的矿卡ID列表
        self.processing_truck_id = None  # 正在服务的矿卡ID

        # 服务能力
        self.service_rate = service_rate  # 每秒服务矿卡数
        self.queue_limit = queue_limit  # 队列上限

        # 显示顺序
        self.display_order = display_order

    def add_to_queue(self, truck_id: int) -> bool:
        """将矿卡加入队列"""
        # 检查矿卡是否已在队列中或正在被服务
        if truck_id in self.queue or self.processing_truck_id == truck_id:
            return False
        if len(self.queue) < self.queue_limit:
            self.queue.append(truck_id)
            return True
        return False

    def remove_from_queue(self, truck_id: int):
        """从队列中移除矿卡"""
        if truck_id in self.queue:
            self.queue.remove(truck_id)

    def get_queue_length(self) -> int:
        """获取队列长度"""
        length = len(self.queue)
        if self.processing_truck_id is not None:
            length += 1
        return length

    def is_available(self) -> bool:
        """检查站点是否可用（没有矿卡在服务）"""
        return self.processing_truck_id is None

    def start_service(self, truck_id: int) -> bool:
        """开始服务一辆矿卡，返回是否成功"""
        if not self.is_available():
            return False
        # 从队列中移除该矿卡
        self.remove_from_queue(truck_id)
        self.processing_truck_id = truck_id
        return True

    def finish_service(self):
        """完成服务，让队列中的下一辆矿卡开始服务"""
        self.processing_truck_id = None
        # 让队列中的下一辆矿卡开始服务
        if self.queue:
            next_truck_id = self.queue.pop(0)
            self.processing_truck_id = next_truck_id
            return next_truck_id
        return None

    def to_dict(self):
        """转换为字典用于序列化"""
        return {
            "id": self.id,
            "x": self.x,
            "y": self.y,
            "is_loading": self.is_loading,
            "name": self.name,
            "queue": self.queue,
            "processing_truck_id": self.processing_truck_id,
            "queue_length": self.get_queue_length(),
            "display_order": self.display_order
        }
