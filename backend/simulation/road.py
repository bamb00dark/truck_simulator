import math
import heapq

# 车道宽度
LANE_WIDTH = 10


class RoadNode:
    """道路节点"""

    def __init__(self, node_id: int, x: float, y: float):
        self.id = node_id
        self.x = x
        self.y = y
        self.connections = []  # 连接的节点 (node_id, distance)

    def add_connection(self, node_id: int, distance: float):
        """添加连接"""
        self.connections.append((node_id, distance))


class RoadNetwork:
    """道路网络"""

    def __init__(self, width=1200, height=800):
        self.nodes = {}
        self.width = width
        self.height = height

    def add_node(self, node_id: int, x: float, y: float):
        """添加节点"""
        self.nodes[node_id] = RoadNode(node_id, x, y)

    def add_edge(self, node_id1: int, node_id2: int):
        """添加边连接"""
        if node_id1 not in self.nodes or node_id2 not in self.nodes:
            return

        node1 = self.nodes[node_id1]
        node2 = self.nodes[node_id2]
        dx = node1.x - node2.x
        dy = node1.y - node2.y
        distance = math.sqrt(dx * dx + dy * dy)

        node1.add_connection(node_id2, distance)
        node2.add_connection(node_id1, distance)

    def find_path(self, start_x: float, start_y: float, end_x: float, end_y: float):
        """使用 A* 算法查找路径"""
        # 找到最近的起始和目标节点
        start_node = self._find_nearest_node(start_x, start_y)
        end_node = self._find_nearest_node(end_x, end_y)

        if start_node is None or end_node is None:
            return []

        # A* 算法
        open_set = [(0, start_node.id)]
        came_from = {}
        g_score = {start_node.id: 0}
        f_score = {start_node.id: self._heuristic(start_node, end_node)}

        while open_set:
            _, current_id = heapq.heappop(open_set)

            if current_id == end_node.id:
                return self._reconstruct_path(came_from, current_id, start_x, start_y, end_x, end_y)

            current_node = self.nodes[current_id]
            for neighbor_id, distance in current_node.connections:
                tentative_g = g_score.get(current_id, float('inf')) + distance

                if tentative_g < g_score.get(neighbor_id, float('inf')):
                    came_from[neighbor_id] = current_id
                    g_score[neighbor_id] = tentative_g
                    f_score[neighbor_id] = tentative_g + self._heuristic(self.nodes[neighbor_id], end_node)
                    heapq.heappush(open_set, (f_score[neighbor_id], neighbor_id))

        return []

    def _find_nearest_node(self, x: float, y: float):
        """找到最近的节点"""
        if not self.nodes:
            return None

        min_dist = float('inf')
        nearest = None

        for node in self.nodes.values():
            dx = node.x - x
            dy = node.y - y
            dist = dx * dx + dy * dy
            if dist < min_dist:
                min_dist = dist
                nearest = node

        return nearest

    def _heuristic(self, node_a, node_b):
        """A* 启发函数"""
        dx = node_a.x - node_b.x
        dy = node_a.y - node_b.y
        return math.sqrt(dx * dx + dy * dy)

    def _reconstruct_path(self, came_from, current_id, start_x, start_y, end_x, end_y):
        """重建路径"""
        node_ids = []

        while current_id in came_from:
            node_ids.append(current_id)
            current_id = came_from[current_id]
        node_ids.append(current_id)

        node_ids.reverse()

        # 直接使用节点坐标，不做偏移
        # 矿卡在站点完成转载后会180度掉头
        all_points = [(start_x, start_y)]
        for node_id in node_ids:
            node = self.nodes[node_id]
            all_points.append((node.x, node.y))
        all_points.append((end_x, end_y))

        # 过滤掉连续重复的点
        cleaned_points = [all_points[0]] if all_points else []
        for i in range(1, len(all_points)):
            prev = cleaned_points[-1]
            curr = all_points[i]
            # 如果当前点和上一个点完全相同，跳过
            if curr[0] != prev[0] or curr[1] != prev[1]:
                cleaned_points.append(curr)

        return cleaned_points

    def get_edges(self):
        """获取所有边用于绘制"""
        edges = set()
        for node in self.nodes.values():
            for neighbor_id, _ in node.connections:
                edge = tuple(sorted([node.id, neighbor_id]))
                edges.add(edge)
        return edges
