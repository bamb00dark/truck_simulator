import sqlite3
import os
import json
from typing import Dict, List, Any, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'simulator.db')


def get_db():
    """获取数据库连接"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """初始化数据库表"""
    conn = get_db()
    cursor = conn.cursor()

    # 配置方案表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS schemes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            is_active INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 车辆配置
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS truck_config (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            max_speed REAL DEFAULT 80,
            acceleration REAL DEFAULT 30,
            deceleration REAL DEFAULT 50,
            turn_speed REAL DEFAULT 2.0,
            max_load REAL DEFAULT 100,
            load_time REAL DEFAULT 5.0,
            unload_time REAL DEFAULT 3.0,
            count INTEGER DEFAULT 15
        )
    ''')

    # 装载站
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS loading_stations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            station_id INTEGER,
            name TEXT,
            x REAL,
            y REAL,
            service_rate REAL DEFAULT 1.0,
            queue_limit INTEGER DEFAULT 5,
            display_order INTEGER DEFAULT 0
        )
    ''')

    # 卸载站
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS unloading_stations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            station_id INTEGER,
            name TEXT,
            x REAL,
            y REAL,
            service_rate REAL DEFAULT 1.0,
            queue_limit INTEGER DEFAULT 5,
            display_order INTEGER DEFAULT 0
        )
    ''')

    # 道路节点
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS road_nodes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            x REAL,
            y REAL
        )
    ''')

    # 道路边
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS road_edges (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            node_from INTEGER,
            node_to INTEGER
        )
    ''')

    # 停车场
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS parking (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id INTEGER REFERENCES schemes(id) ON DELETE CASCADE,
            x REAL,
            y REAL
        )
    ''')

    conn.commit()
    conn.close()

    # 数据迁移：为已有站点分配 display_order
    _migrate_display_order()


def _migrate_display_order():
    """为已有站点分配 display_order（用于已存在的表添加新字段）"""
    conn = get_db()
    cursor = conn.cursor()

    try:
        # 首先检查列是否存在，如果不存在则添加
        cursor.execute("PRAGMA table_info(loading_stations)")
        columns = [col[1] for col in cursor.fetchall()]
        if 'display_order' not in columns:
            cursor.execute('ALTER TABLE loading_stations ADD COLUMN display_order INTEGER DEFAULT 0')

        cursor.execute("PRAGMA table_info(unloading_stations)")
        columns = [col[1] for col in cursor.fetchall()]
        if 'display_order' not in columns:
            cursor.execute('ALTER TABLE unloading_stations ADD COLUMN display_order INTEGER DEFAULT 0')

        # 为已有站点分配顺序
        cursor.execute('''
            UPDATE loading_stations
            SET display_order = (
                SELECT COUNT(*) FROM loading_stations AS t2
                WHERE t2.id <= loading_stations.id
            )
            WHERE display_order = 0 OR display_order IS NULL
        ''')

        cursor.execute('''
            UPDATE unloading_stations
            SET display_order = (
                SELECT COUNT(*) FROM unloading_stations AS t2
                WHERE t2.id <= unloading_stations.id
            )
            WHERE display_order = 0 OR display_order IS NULL
        ''')

        conn.commit()
    except Exception as e:
        print(f"Migration error: {e}")
        conn.rollback()
    finally:
        conn.close()

def create_scheme(name: str) -> int:
    """创建配置方案"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('INSERT INTO schemes (name) VALUES (?)', (name,))
    scheme_id = cursor.lastrowid
    conn.commit()

    # 创建默认配置
    _create_default_config(scheme_id)

    conn.close()
    return scheme_id


def _create_default_config(scheme_id: int):
    """为方案创建默认配置"""
    conn = get_db()
    cursor = conn.cursor()

    # 车辆默认配置
    cursor.execute('''
        INSERT INTO truck_config (scheme_id) VALUES (?)
    ''', (scheme_id,))

    # 停车场默认配置
    cursor.execute('''
        INSERT INTO parking (scheme_id, x, y) VALUES (?, 600, 760)
    ''', (scheme_id,))

    conn.commit()
    conn.close()


def get_schemes() -> List[Dict]:
    """获取所有配置方案"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('SELECT id, name, is_active, created_at FROM schemes ORDER BY id')
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]


def get_scheme(scheme_id: int) -> Optional[Dict]:
    """获取配置方案"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('SELECT id, name, is_active, created_at FROM schemes WHERE id = ?', (scheme_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def delete_scheme(scheme_id: int) -> bool:
    """删除配置方案"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM schemes WHERE id = ?', (scheme_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def set_active_scheme(scheme_id: int):
    """设置活动方案"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('UPDATE schemes SET is_active = 0')
    cursor.execute('UPDATE schemes SET is_active = 1 WHERE id = ?', (scheme_id,))
    conn.commit()
    conn.close()


# ========== 车辆配置 ==========

def get_truck_config(scheme_id: int) -> Optional[Dict]:
    """获取车辆配置"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT id, max_speed, acceleration, deceleration, turn_speed,
               max_load, load_time, unload_time, count
        FROM truck_config WHERE scheme_id = ?
    ''', (scheme_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def update_truck_config(scheme_id: int, data: Dict) -> bool:
    """更新车辆配置"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE truck_config SET
            max_speed = ?,
            acceleration = ?,
            deceleration = ?,
            turn_speed = ?,
            max_load = ?,
            load_time = ?,
            unload_time = ?,
            count = ?
        WHERE scheme_id = ?
    ''', (data.get('max_speed', 80), data.get('acceleration', 30),
          data.get('deceleration', 50), data.get('turn_speed', 2.0),
          data.get('max_load', 100), data.get('load_time', 5.0),
          data.get('unload_time', 3.0), data.get('count', 15),
          scheme_id))
    updated = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return updated


# ========== 站点配置 ==========

def get_loading_stations(scheme_id: int) -> List[Dict]:
    """获取装载站列表"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT id, station_id, name, x, y, service_rate, queue_limit, display_order
        FROM loading_stations WHERE scheme_id = ? ORDER BY display_order
    ''', (scheme_id,))
    rows = cursor.fetchall()
    conn.close()
    result = []
    for row in rows:
        d = dict(row)
        # 如果没有 station_id，使用数据库自增 id
        if d.get('station_id') is None:
            d['station_id'] = d['id']
        result.append(d)
    return result


def add_loading_station(scheme_id: int, data: Dict) -> int:
    """添加装载站"""
    conn = get_db()
    cursor = conn.cursor()

    # 获取当前最大 display_order
    cursor.execute('SELECT MAX(display_order) FROM loading_stations WHERE scheme_id = ?', (scheme_id,))
    result = cursor.fetchone()
    max_order = (result[0] + 1) if result[0] is not None else 0

    cursor.execute('''
        INSERT INTO loading_stations (scheme_id, station_id, name, x, y, service_rate, queue_limit, display_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (scheme_id, data.get('station_id'),
          data.get('name', '新装载站'),
          data.get('x', 0), data.get('y', 0),
          data.get('service_rate', 1.0), data.get('queue_limit', 5), max_order))
    station_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return station_id


def update_loading_station(station_id: int, data: Dict) -> bool:
    """更新装载站"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE loading_stations SET
            station_id = ?, name = ?, x = ?, y = ?, service_rate = ?, queue_limit = ?
        WHERE id = ?
    ''', (data.get('station_id'), data.get('name'), data.get('x'), data.get('y'),
          data.get('service_rate'), data.get('queue_limit'), station_id))
    updated = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return updated


def delete_loading_station(station_id: int) -> bool:
    """删除装载站"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM loading_stations WHERE id = ?', (station_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def get_unloading_stations(scheme_id: int) -> List[Dict]:
    """获取卸载站列表"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT id, station_id, name, x, y, service_rate, queue_limit, display_order
        FROM unloading_stations WHERE scheme_id = ? ORDER BY display_order
    ''', (scheme_id,))
    rows = cursor.fetchall()
    conn.close()
    result = []
    for row in rows:
        d = dict(row)
        if d.get('station_id') is None:
            d['station_id'] = d['id']
        result.append(d)
    return result


def add_unloading_station(scheme_id: int, data: Dict) -> int:
    """添加卸载站"""
    conn = get_db()
    cursor = conn.cursor()

    # 获取当前最大 display_order
    cursor.execute('SELECT MAX(display_order) FROM unloading_stations WHERE scheme_id = ?', (scheme_id,))
    result = cursor.fetchone()
    max_order = (result[0] + 1) if result[0] is not None else 0

    cursor.execute('''
        INSERT INTO unloading_stations (scheme_id, station_id, name, x, y, service_rate, queue_limit, display_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (scheme_id, data.get('station_id'),
          data.get('name', '新卸载站'),
          data.get('x', 0), data.get('y', 0),
          data.get('service_rate', 1.0), data.get('queue_limit', 5), max_order))
    station_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return station_id


def update_unloading_station(station_id: int, data: Dict) -> bool:
    """更新卸载站"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE unloading_stations SET
            station_id = ?, name = ?, x = ?, y = ?, service_rate = ?, queue_limit = ?
        WHERE id = ?
    ''', (data.get('station_id'), data.get('name'), data.get('x'), data.get('y'),
          data.get('service_rate'), data.get('queue_limit'), station_id))
    updated = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return updated


def delete_unloading_station(station_id: int) -> bool:
    """删除卸载站"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM unloading_stations WHERE id = ?', (station_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


# ========== 道路网络 ==========

def get_road_network(scheme_id: int) -> Dict:
    """获取道路网络"""
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute('SELECT id, x, y FROM road_nodes WHERE scheme_id = ?', (scheme_id,))
    nodes = [dict(row) for row in cursor.fetchall()]

    cursor.execute('SELECT node_from, node_to FROM road_edges WHERE scheme_id = ?', (scheme_id,))
    edges = [[row['node_from'], row['node_to']] for row in cursor.fetchall()]

    conn.close()
    return {'nodes': nodes, 'edges': edges}


def update_road_network(scheme_id: int, data: Dict):
    """更新道路网络"""
    conn = get_db()
    cursor = conn.cursor()

    # 删除旧的
    cursor.execute('DELETE FROM road_nodes WHERE scheme_id = ?', (scheme_id,))
    cursor.execute('DELETE FROM road_edges WHERE scheme_id = ?', (scheme_id,))

    # 添加新的 - 保留原始节点ID
    nodes = data.get('nodes', [])
    for node in nodes:
        node_id = node.get('id', 0)
        cursor.execute('INSERT INTO road_nodes (id, scheme_id, x, y) VALUES (?, ?, ?, ?)',
                      (node_id, scheme_id, node.get('x', 0), node.get('y', 0)))

    edges = data.get('edges', [])
    for edge in edges:
        cursor.execute('INSERT INTO road_edges (scheme_id, node_from, node_to) VALUES (?, ?, ?)',
                      (scheme_id, edge[0], edge[1]))

    conn.commit()
    conn.close()


def batch_update_all(scheme_id: int, data: Dict):
    """批量更新所有配置（道路网络、站点、停车场）"""
    conn = get_db()
    cursor = conn.cursor()

    try:
        # 1. 更新道路网络
        cursor.execute('DELETE FROM road_nodes WHERE scheme_id = ? AND id >= 0', (scheme_id,))
        cursor.execute('DELETE FROM road_edges WHERE scheme_id = ?', (scheme_id,))

        nodes = data.get('road_nodes', {})
        for node_id, node in nodes.items():
            nid = int(node_id)
            if nid >= 0:  # 只更新普通道路节点，不更新站点(-1,-2...)和停车场(-999)
                cursor.execute('INSERT OR REPLACE INTO road_nodes (id, scheme_id, x, y) VALUES (?, ?, ?, ?)',
                              (nid, scheme_id, node.get('x', 0), node.get('y', 0)))

        edges = data.get('road_edges', [])
        for edge in edges:
            cursor.execute('INSERT INTO road_edges (scheme_id, node_from, node_to) VALUES (?, ?, ?)',
                          (scheme_id, edge[0], edge[1]))

        # 2. 更新站点位置
        loading_stations = data.get('loading_stations', [])
        for station in loading_stations:
            station_id = station.get('id')
            x = station.get('x', 0)
            y = station.get('y', 0)
            # 尝试用 id 匹配
            cursor.execute('''
                UPDATE loading_stations SET x = ?, y = ?
                WHERE scheme_id = ? AND id = ?
            ''', (x, y, scheme_id, station_id))
            # 如果没有更新任何行，尝试用 station_id 匹配
            if cursor.rowcount == 0:
                cursor.execute('''
                    UPDATE loading_stations SET x = ?, y = ?
                    WHERE scheme_id = ? AND station_id = ?
                ''', (x, y, scheme_id, station_id))

        unloading_stations = data.get('unloading_stations', [])
        for station in unloading_stations:
            station_id = station.get('id')
            x = station.get('x', 0)
            y = station.get('y', 0)
            cursor.execute('''
                UPDATE unloading_stations SET x = ?, y = ?
                WHERE scheme_id = ? AND id = ?
            ''', (x, y, scheme_id, station_id))
            if cursor.rowcount == 0:
                cursor.execute('''
                    UPDATE unloading_stations SET x = ?, y = ?
                    WHERE scheme_id = ? AND station_id = ?
                ''', (x, y, scheme_id, station_id))

        # 3. 更新停车场位置
        parking = data.get('parking', {})
        if parking:
            cursor.execute('UPDATE parking SET x = ?, y = ? WHERE scheme_id = ?',
                          (parking.get('x', 600), parking.get('y', 760), scheme_id))

        conn.commit()
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()


def add_road_node(scheme_id: int, x: float, y: float) -> int:
    """添加道路节点，返回从0开始的连续索引"""
    conn = get_db()
    cursor = conn.cursor()

    # 获取当前最大ID
    cursor.execute('SELECT MAX(id) FROM road_nodes WHERE scheme_id = ?', (scheme_id,))
    result = cursor.fetchone()
    new_id = (result[0] + 1) if result[0] is not None else 0

    # 插入时使用新的ID（需要修改表结构移除AUTOINCREMENT）
    cursor.execute('INSERT INTO road_nodes (id, scheme_id, x, y) VALUES (?, ?, ?, ?)',
                  (new_id, scheme_id, x, y))

    conn.commit()
    conn.close()
    return new_id


def delete_road_node(scheme_id: int, node_id: int) -> bool:
    """删除道路节点，同时删除关联的边"""
    conn = get_db()
    cursor = conn.cursor()

    # 删除关联的边
    cursor.execute('DELETE FROM road_edges WHERE scheme_id = ? AND (node_from = ? OR node_to = ?)',
                  (scheme_id, node_id, node_id))

    # 删除节点
    cursor.execute('DELETE FROM road_nodes WHERE scheme_id = ? AND id = ?',
                  (scheme_id, node_id))

    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def add_road_edge(scheme_id: int, node_from: int, node_to: int) -> bool:
    """添加道路边"""
    conn = get_db()
    cursor = conn.cursor()

    # 检查两个节点是否存在
    # 节点类型：道路节点(>=0)、装载站(-1到-99)、卸载站(-101到-199)、停车场(-999)
    valid_from = _is_valid_node(scheme_id, node_from, cursor)
    valid_to = _is_valid_node(scheme_id, node_to, cursor)

    if not valid_from or not valid_to:
        conn.close()
        return False

    cursor.execute('INSERT INTO road_edges (scheme_id, node_from, node_to) VALUES (?, ?, ?)',
                  (scheme_id, node_from, node_to))

    conn.commit()
    conn.close()
    return True


def _is_valid_node(scheme_id: int, node_id: int, cursor) -> bool:
    """检查节点是否有效"""
    if node_id >= 0:
        # 道路节点：检查 road_nodes 表
        cursor.execute('SELECT id FROM road_nodes WHERE scheme_id = ? AND id = ?',
                      (scheme_id, node_id))
        return cursor.fetchone() is not None
    elif -100 < node_id < 0:
        # 装载站：-1对应第0个装载站，-2对应第1个，以此类推
        station_index = -node_id - 1
        cursor.execute('SELECT id FROM loading_stations WHERE scheme_id = ? ORDER BY id LIMIT 1 OFFSET ?',
                      (scheme_id, station_index))
        return cursor.fetchone() is not None
    elif -200 < node_id <= -100:
        # 卸载站：-101对应第0个卸载站，-102对应第1个，以此类推
        station_index = -node_id - 101
        cursor.execute('SELECT id FROM unloading_stations WHERE scheme_id = ? ORDER BY id LIMIT 1 OFFSET ?',
                      (scheme_id, station_index))
        return cursor.fetchone() is not None
    elif node_id == -999:
        # 停车场：检查 parking 表
        cursor.execute('SELECT x, y FROM parking WHERE scheme_id = ?', (scheme_id,))
        return cursor.fetchone() is not None
    return False


def delete_road_edge(scheme_id: int, node_from: int, node_to: int) -> bool:
    """删除道路边"""
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute('''DELETE FROM road_edges WHERE scheme_id = ?
                  AND ((node_from = ? AND node_to = ?) OR (node_from = ? AND node_to = ?))''',
                  (scheme_id, node_from, node_to, node_to, node_from))

    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


# ========== 停车场 ==========

def get_parking(scheme_id: int) -> Optional[Dict]:
    """获取停车场配置"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('SELECT x, y FROM parking WHERE scheme_id = ?', (scheme_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def update_parking(scheme_id: int, data: Dict) -> bool:
    """更新停车场配置"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE parking SET x = ?, y = ? WHERE scheme_id = ?
    ''', (data.get('x', 600), data.get('y', 760), scheme_id))
    updated = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return updated


# ========== 获取完整配置 ==========

def get_full_config(scheme_id: int) -> Dict:
    """获取完整配置"""
    return {
        'truck': get_truck_config(scheme_id),
        'loading_stations': get_loading_stations(scheme_id),
        'unloading_stations': get_unloading_stations(scheme_id),
        'road_network': get_road_network(scheme_id),
        'parking': get_parking(scheme_id)
    }


# ========== 从 JSON 导入 ==========

def import_from_json(scheme_id: int, json_path: str):
    """从 JSON 文件导入配置"""
    with open(json_path, 'r', encoding='utf-8') as f:
        config = json.load(f)

    conn = get_db()
    cursor = conn.cursor()

    # 更新车辆配置
    truck = config.get('truck', {})
    cursor.execute('''
        UPDATE truck_config SET
            max_speed = ?,
            acceleration = ?,
            deceleration = ?,
            turn_speed = ?,
            max_load = ?,
            load_time = ?,
            unload_time = ?,
            count = ?
        WHERE scheme_id = ?
    ''', (truck.get('max_speed', 80), truck.get('acceleration', 30),
          truck.get('deceleration', 50), truck.get('turn_speed', 2.0),
          truck.get('max_load', 100), truck.get('load_time', 5.0),
          truck.get('unload_time', 3.0), truck.get('count', 15),
          scheme_id))

    # 更新停车场
    parking = config.get('parking', {})
    cursor.execute('UPDATE parking SET x = ?, y = ? WHERE scheme_id = ?',
                  (parking.get('x', 600), parking.get('y', 760), scheme_id))

    # 装载站
    cursor.execute('DELETE FROM loading_stations WHERE scheme_id = ?', (scheme_id,))
    for station in config.get('stations', {}).get('loading', []):
        cursor.execute('''
            INSERT INTO loading_stations (scheme_id, station_id, name, x, y, service_rate, queue_limit)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (scheme_id, station.get('id'), station.get('name', ''), station.get('x', 0),
              station.get('y', 0), station.get('service_rate', 1.0),
              station.get('queue_limit', 5)))

    # 卸载站
    cursor.execute('DELETE FROM unloading_stations WHERE scheme_id = ?', (scheme_id,))
    for station in config.get('stations', {}).get('unloading', []):
        cursor.execute('''
            INSERT INTO unloading_stations (scheme_id, station_id, name, x, y, service_rate, queue_limit)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (scheme_id, station.get('id'), station.get('name', ''), station.get('x', 0),
              station.get('y', 0), station.get('service_rate', 1.0),
              station.get('queue_limit', 5)))

    # 道路网络
    cursor.execute('DELETE FROM road_nodes WHERE scheme_id = ?', (scheme_id,))
    cursor.execute('DELETE FROM road_edges WHERE scheme_id = ?', (scheme_id,))
    road = config.get('road_network', {})
    for node in road.get('nodes', []):
        cursor.execute('INSERT INTO road_nodes (scheme_id, x, y) VALUES (?, ?, ?)',
                       (scheme_id, node.get('x', 0), node.get('y', 0)))
    for edge in road.get('edges', []):
        cursor.execute('INSERT INTO road_edges (scheme_id, node_from, node_to) VALUES (?, ?, ?)',
                       (scheme_id, edge[0], edge[1]))

    conn.commit()
    conn.close()


# ========== 站点显示顺序 ==========

def get_station_order(scheme_id: int) -> Dict:
    """获取站点显示顺序"""
    conn = get_db()
    cursor = conn.cursor()

    # 获取装载站顺序
    cursor.execute('''
        SELECT id, display_order FROM loading_stations
        WHERE scheme_id = ? ORDER BY display_order
    ''', (scheme_id,))
    loading_order = [row['id'] for row in cursor.fetchall()]

    # 获取卸载站顺序
    cursor.execute('''
        SELECT id, display_order FROM unloading_stations
        WHERE scheme_id = ? ORDER BY display_order
    ''', (scheme_id,))
    unloading_order = [row['id'] for row in cursor.fetchall()]

    conn.close()
    return {
        'loading_order': loading_order,
        'unloading_order': unloading_order
    }


def update_station_order(scheme_id: int, data: Dict) -> bool:
    """更新站点显示顺序"""
    conn = get_db()
    cursor = conn.cursor()

    try:
        loading_order = data.get('loading_order', [])
        for idx, station_id in enumerate(loading_order):
            cursor.execute('''
                UPDATE loading_stations SET display_order = ?
                WHERE id = ? AND scheme_id = ?
            ''', (idx, station_id, scheme_id))

        unloading_order = data.get('unloading_order', [])
        for idx, station_id in enumerate(unloading_order):
            cursor.execute('''
                UPDATE unloading_stations SET display_order = ?
                WHERE id = ? AND scheme_id = ?
            ''', (idx, station_id, scheme_id))

        conn.commit()
        conn.close()
        return True
    except Exception as e:
        conn.rollback()
        conn.close()
        return False


# 初始化数据库
init_db()
