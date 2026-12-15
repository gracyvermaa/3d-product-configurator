import copy
import json
import math
import struct
from collections import Counter, defaultdict
from pathlib import Path


MODEL_FILES = (
    "Tent_5_5.glb",
    "Tent_6_5_6_5.glb",
    "Tent_8_8.glb",
)

FABRIC_MATERIALS = {"fabric_Mat", "Inner_fabric"}
PANEL_ORDER = ("front", "back", "right", "left", "roof")
PANEL_LABELS = {
    "front": "Front",
    "back": "Back",
    "right": "Right",
    "left": "Left",
    "roof": "Roof",
}
PANEL_AXES = {
    "front": "+Z",
    "back": "-Z",
    "right": "+X",
    "left": "-X",
    "roof": "all four roof facets",
}
ROOF_COMPONENT_COUNT = 4
MIN_ROOF_HEIGHT_GAP = 0.2

COMPONENTS = {
    5120: ("b", 1),
    5121: ("B", 1),
    5122: ("h", 2),
    5123: ("H", 2),
    5125: ("I", 4),
    5126: ("f", 4),
}
TYPE_WIDTHS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}

MARGIN = 0.04
SIDE_GAP_X = 0.04
SIDE_GAP_Y = 0.02
SIDE_TILE_WIDTH = 0.44
ROOF_TILE_X = 0.06
ROOF_TILE_WIDTH = 0.88
ROOF_FACET_GAP = 0.02
UV_LIMIT = 0.96


def align_buffer(data):
    while len(data) % 4:
        data.append(0)


def read_glb(path):
    data = path.read_bytes()
    magic, version, declared_length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or declared_length != len(data):
        raise ValueError(f"{path.name} is not a valid GLB 2.0 file")

    offset = 12
    json_chunk = None
    binary_chunk = None
    while offset < len(data):
        chunk_length, chunk_type = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk = data[offset:offset + chunk_length]
        offset += chunk_length
        if chunk_type == b"JSON":
            json_chunk = chunk
        elif chunk_type == b"BIN\x00":
            binary_chunk = chunk

    if json_chunk is None or binary_chunk is None:
        raise ValueError(f"{path.name} must contain JSON and BIN chunks")
    return json.loads(json_chunk.decode("utf-8")), bytearray(binary_chunk)


def write_glb(path, document, binary):
    document["buffers"][0]["byteLength"] = len(binary)
    json_chunk = json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_chunk += b" " * ((-len(json_chunk)) % 4)
    binary_chunk = bytes(binary) + b"\x00" * ((-len(binary)) % 4)
    total_length = 12 + 8 + len(json_chunk) + 8 + len(binary_chunk)
    with path.open("wb") as output:
        output.write(struct.pack("<4sII", b"glTF", 2, total_length))
        output.write(struct.pack("<I4s", len(json_chunk), b"JSON"))
        output.write(json_chunk)
        output.write(struct.pack("<I4s", len(binary_chunk), b"BIN\x00"))
        output.write(binary_chunk)


def read_accessor(document, binary, accessor_index):
    accessor = document["accessors"][accessor_index]
    if "sparse" in accessor:
        raise ValueError("Sparse accessors are not supported by this asset script")

    view = document["bufferViews"][accessor["bufferView"]]
    if view.get("buffer", 0) != 0:
        raise ValueError("Only the GLB's embedded buffer is supported")

    component_format, component_size = COMPONENTS[accessor["componentType"]]
    width = TYPE_WIDTHS[accessor["type"]]
    element_size = component_size * width
    stride = view.get("byteStride", element_size)
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    format_string = "<" + component_format * width

    return [
        struct.unpack_from(format_string, binary, start + row * stride)
        for row in range(accessor["count"])
    ]


def append_accessor(document, binary, rows, component_type, accessor_type, target, template=None):
    if not rows:
        raise ValueError("Cannot write an empty accessor")

    component_format, _ = COMPONENTS[component_type]
    width = TYPE_WIDTHS[accessor_type]
    format_string = "<" + component_format * width
    align_buffer(binary)
    offset = len(binary)
    for row in rows:
        binary.extend(struct.pack(format_string, *row))

    view_index = len(document["bufferViews"])
    document["bufferViews"].append({
        "buffer": 0,
        "byteOffset": offset,
        "byteLength": len(binary) - offset,
        "target": target,
    })

    accessor = {
        "bufferView": view_index,
        "componentType": component_type,
        "count": len(rows),
        "type": accessor_type,
    }
    if template:
        for key in ("normalized", "name", "extras", "extensions"):
            if key in template:
                accessor[key] = copy.deepcopy(template[key])
    if accessor_type == "SCALAR":
        accessor["min"] = [min(row[0] for row in rows)]
        accessor["max"] = [max(row[0] for row in rows)]
    else:
        accessor["min"] = [min(row[index] for row in rows) for index in range(width)]
        accessor["max"] = [max(row[index] for row in rows) for index in range(width)]

    accessor_index = len(document["accessors"])
    document["accessors"].append(accessor)
    return accessor_index


def subtract(left, right):
    return tuple(left[index] - right[index] for index in range(3))


def dot(left, right):
    return sum(left[index] * right[index] for index in range(3))


def cross(left, right):
    return (
        left[1] * right[2] - left[2] * right[1],
        left[2] * right[0] - left[0] * right[2],
        left[0] * right[1] - left[1] * right[0],
    )


def normalize(vector):
    length = math.sqrt(dot(vector, vector))
    if length == 0:
        raise ValueError("Cannot normalize a zero-length vector")
    return tuple(value / length for value in vector)


def triangle_area_vector(points):
    return cross(subtract(points[1], points[0]), subtract(points[2], points[0]))


def connected_triangle_components(positions, indices):
    parent = list(range(len(positions)))

    def find(vertex):
        while parent[vertex] != vertex:
            parent[vertex] = parent[parent[vertex]]
            vertex = parent[vertex]
        return vertex

    def union(first, second):
        first_root = find(first)
        second_root = find(second)
        if first_root != second_root:
            parent[second_root] = first_root

    triangles = []
    for offset in range(0, len(indices), 3):
        triangle = tuple(indices[offset:offset + 3])
        triangles.append(triangle)
        union(triangle[0], triangle[1])
        union(triangle[1], triangle[2])

    components = defaultdict(list)
    for triangle in triangles:
        components[find(triangle[0])].append(triangle)
    return list(components.values())


def classify_component(positions, triangles, roof_threshold):
    vertex_ids = {vertex for triangle in triangles for vertex in triangle}
    points = [positions[index] for index in vertex_ids]
    center_x = sum(point[0] for point in points) / len(points)
    center_z = sum(point[2] for point in points) / len(points)
    max_y = max(point[1] for point in points)

    area_vector = [0.0, 0.0, 0.0]
    horizontal_strength = [0.0, 0.0]
    for triangle in triangles:
        triangle_points = [positions[index] for index in triangle]
        normal = triangle_area_vector(triangle_points)
        if normal[1] < 0:
            normal = tuple(-value for value in normal)
        for axis in range(3):
            area_vector[axis] += normal[axis]
        horizontal_strength[0] += abs(normal[0])
        horizontal_strength[1] += abs(normal[2])

    if max_y > roof_threshold:
        if abs(area_vector[0]) >= abs(area_vector[2]):
            facet = "right" if area_vector[0] >= 0 else "left"
        else:
            facet = "front" if area_vector[2] >= 0 else "back"
        if abs(area_vector[0]) + abs(area_vector[2]) < 1e-8:
            raise ValueError("Could not determine a roof facet from its geometry")
        return "roof", facet, area_vector

    min_x = min(point[0] for point in points)
    max_x = max(point[0] for point in points)
    min_z = min(point[2] for point in points)
    max_z = max(point[2] for point in points)
    span_x = max_x - min_x
    span_z = max_z - min_z
    if span_x + 1e-6 < span_z:
        panel = "right" if center_x >= 0 else "left"
    elif span_z + 1e-6 < span_x:
        panel = "front" if center_z >= 0 else "back"
    elif horizontal_strength[0] > horizontal_strength[1]:
        panel = "right" if center_x >= 0 else "left"
    elif horizontal_strength[1] > horizontal_strength[0]:
        panel = "front" if center_z >= 0 else "back"
    else:
        raise ValueError("Could not determine a side panel from its geometry")
    return panel, None, None


def panel_u(panel, point):
    if panel == "front":
        return point[0]
    if panel == "back":
        return -point[0]
    if panel == "right":
        return -point[2]
    if panel == "left":
        return point[2]
    raise ValueError(f"Unknown side panel: {panel}")


def panel_uv_layout(panel_points, roof_area_vectors):
    side_bounds = {}
    side_heights = {}
    for panel in ("front", "back", "right", "left"):
        points = panel_points[panel]
        u_values = [panel_u(panel, point) for point in points]
        y_values = [point[1] for point in points]
        bounds = (min(u_values), max(u_values), min(y_values), max(y_values))
        if bounds[1] <= bounds[0] or bounds[3] <= bounds[2]:
            raise ValueError(f"{panel} has invalid geometry bounds")
        side_bounds[panel] = bounds
        aspect_ratio = (bounds[1] - bounds[0]) / (bounds[3] - bounds[2])
        side_heights[panel] = SIDE_TILE_WIDTH / aspect_ratio

    row_heights = (
        max(side_heights["front"], side_heights["back"]),
        max(side_heights["right"], side_heights["left"]),
    )
    row_starts = (
        MARGIN,
        MARGIN + row_heights[0] + SIDE_GAP_Y,
    )
    roof_y = row_starts[1] + row_heights[1] + SIDE_GAP_Y

    side_tiles = {
        "front": (MARGIN, row_starts[0], SIDE_TILE_WIDTH, side_heights["front"]),
        "back": (MARGIN + SIDE_TILE_WIDTH + SIDE_GAP_X, row_starts[0], SIDE_TILE_WIDTH, side_heights["back"]),
        "right": (MARGIN, row_starts[1], SIDE_TILE_WIDTH, side_heights["right"]),
        "left": (MARGIN + SIDE_TILE_WIDTH + SIDE_GAP_X, row_starts[1], SIDE_TILE_WIDTH, side_heights["left"]),
    }

    roof_bases = {
        "front": (1.0, 0.0, 0.0),
        "back": (-1.0, 0.0, 0.0),
        "right": (0.0, 0.0, -1.0),
        "left": (0.0, 0.0, 1.0),
    }
    roof_projection = {}
    roof_aspects = []

    for facet in ("front", "back", "right", "left"):
        normal = normalize(tuple(
            sum(value[index] for value in roof_area_vectors[facet])
            for index in range(3)
        ))
        if normal[1] < 0:
            normal = tuple(-value for value in normal)
        horizontal = math.hypot(normal[0], normal[2])
        if horizontal < 1e-5:
            raise ValueError(f"Could not determine the {facet} roof facet orientation")

        u_axis = roof_bases[facet]
        v_axis = normalize(cross(normal, u_axis))
        if v_axis[1] < 0:
            v_axis = tuple(-value for value in v_axis)
        roof_projection[facet] = (u_axis, v_axis)

        points = panel_points[f"roof:{facet}"]
        u_values = [dot(point, u_axis) for point in points]
        v_values = [dot(point, v_axis) for point in points]
        bounds = (min(u_values), max(u_values), min(v_values), max(v_values))
        if bounds[1] <= bounds[0] or bounds[3] <= bounds[2]:
            raise ValueError(f"{facet} roof facet has invalid geometry bounds")
        roof_projection[facet] += (bounds,)
        roof_aspects.append((bounds[1] - bounds[0]) / (bounds[3] - bounds[2]))

    roof_cell_width = (ROOF_TILE_WIDTH - 3 * ROOF_FACET_GAP) / 4
    roof_aspect = sum(roof_aspects) / len(roof_aspects)
    roof_cell_height = roof_cell_width / roof_aspect
    if roof_y + roof_cell_height > UV_LIMIT:
        raise ValueError("The side panels leave insufficient atlas space for the roof")

    roof_x = ROOF_TILE_X
    roof_cells = {
        facet: (
            roof_x + index * (roof_cell_width + ROOF_FACET_GAP),
            roof_y,
        )
        for index, facet in enumerate(("front", "back", "right", "left"))
    }

    return side_bounds, side_tiles, roof_projection, roof_cells, roof_cell_width, roof_cell_height


def remap_uv(panel, point, facet, layout):
    side_bounds, side_tiles, roof_projection, roof_cells, cell_width, cell_height = layout
    if panel != "roof":
        min_u, max_u, min_y, max_y = side_bounds[panel]
        tile_x, tile_y, tile_width, tile_height = side_tiles[panel]
        u = (panel_u(panel, point) - min_u) / (max_u - min_u)
        v = (point[1] - min_y) / (max_y - min_y)
        return tile_x + u * tile_width, tile_y + v * tile_height

    u_axis, v_axis, bounds = roof_projection[facet]
    min_u, max_u, min_v, max_v = bounds
    horizontal = (dot(point, u_axis) - min_u) / (max_u - min_u)
    slope = (dot(point, v_axis) - min_v) / (max_v - min_v)
    cell_x, cell_y = roof_cells[facet]
    u = horizontal * (1 - slope) + 0.5 * slope
    return cell_x + u * cell_width, cell_y + slope * cell_height


def read_fabric_primitives(document, binary, fabric_mesh):
    primitives = []
    panel_points = defaultdict(list)
    roof_area_vectors = defaultdict(list)
    expected_triangles = Counter()
    expected_geometry = defaultdict(Counter)
    expected_attributes = defaultdict(Counter)
    source_attribute_names = {}
    facet_counts = Counter()

    for primitive in fabric_mesh["primitives"]:
        material_index = primitive.get("material")
        material_name = document["materials"][material_index]["name"]
        if material_name not in FABRIC_MATERIALS:
            raise ValueError(f"Unexpected material in fabric mesh: {material_name}")
        if primitive.get("mode", 4) != 4:
            raise ValueError("Only triangle-list fabric primitives are supported")

        attribute_values = {
            name: read_accessor(document, binary, accessor_index)
            for name, accessor_index in primitive["attributes"].items()
        }
        attribute_names = tuple(sorted(attribute_values))
        existing_names = source_attribute_names.setdefault(material_name, attribute_names)
        if existing_names != attribute_names:
            raise ValueError(f"{material_name} primitives use different vertex attributes")
        positions = attribute_values["POSITION"]
        indices = [row[0] for row in read_accessor(document, binary, primitive["indices"])]
        if len(indices) % 3:
            raise ValueError("Fabric index count is not divisible by three")

        components = connected_triangle_components(positions, indices)
        component_stats = []
        for triangles in components:
            component_points = [
                positions[index]
                for index in {vertex for triangle in triangles for vertex in triangle}
            ]
            component_stats.append((max(point[1] for point in component_points), triangles))

        component_heights = sorted({height for height, _ in component_stats})
        height_gaps = [
            (component_heights[index + 1] - component_heights[index], component_heights[index],
             component_heights[index + 1])
            for index in range(len(component_heights) - 1)
        ]
        if not height_gaps:
            raise ValueError(f"{material_name} has no separable roof components")
        # Roof components sit well above the side and trim components in these models.
        largest_gap, lower_height, upper_height = max(height_gaps)
        if largest_gap < MIN_ROOF_HEIGHT_GAP:
            raise ValueError(f"Could not separate the roof in {material_name}")
        roof_threshold = (lower_height + upper_height) / 2
        roof_components = [
            triangles for height, triangles in component_stats
            if height > roof_threshold
        ]
        if len(roof_components) != ROOF_COMPONENT_COUNT:
            raise ValueError(
                f"Expected four roof components in {material_name}, found {len(roof_components)}"
            )

        groups = defaultdict(list)
        roof_facets = set()
        for _, triangles in component_stats:
            panel, facet, roof_area_vector = classify_component(
                positions,
                triangles,
                roof_threshold,
            )
            if panel == "roof":
                if facet in roof_facets:
                    raise ValueError(f"{material_name} has duplicate {facet} roof components")
                roof_facets.add(facet)
                roof_area_vectors[facet].append(roof_area_vector)

            for triangle in triangles:
                points = [positions[index] for index in triangle]
                groups[panel].append((triangle, facet))
                expected_triangles[(material_name, panel)] += 1
                expected_geometry[(material_name, panel)][
                    tuple(sorted(tuple(point) for point in points))
                ] += 1
                signature = tuple(
                    tuple(attribute_values[name][vertex])
                    for vertex in triangle
                    for name in attribute_names
                )
                expected_attributes[(material_name, panel)][signature] += 1
                for point in points:
                    panel_points[panel].append(point)
                    if panel == "roof":
                        panel_points[f"roof:{facet}"].append(point)
                if panel == "roof":
                    facet_counts[(material_name, facet)] += 1

        if roof_facets != {"front", "back", "right", "left"}:
            raise ValueError(f"{material_name} roof facets do not match the local-axis convention")

        primitives.append({
            "source": primitive,
            "material_index": material_index,
            "material_name": material_name,
            "attributes": attribute_values,
            "groups": groups,
        })

    for panel in PANEL_ORDER:
        if not any(expected_triangles[(material, panel)] for material in FABRIC_MATERIALS):
            raise ValueError(f"No fabric triangles were assigned to {panel}")
    for material in FABRIC_MATERIALS:
        for panel in PANEL_ORDER:
            if not expected_triangles[(material, panel)]:
                raise ValueError(f"{material} has no triangles for {panel}")
        for facet in ("front", "back", "right", "left"):
            if not facet_counts[(material, facet)]:
                raise ValueError(f"{material} has no {facet} roof facet")

    layout = panel_uv_layout(panel_points, roof_area_vectors)
    return (
        primitives,
        expected_triangles,
        expected_geometry,
        expected_attributes,
        source_attribute_names,
        facet_counts,
        layout,
    )


def add_panel_material(document, source_index, panel, cache):
    key = (source_index, panel)
    if key in cache:
        return cache[key]

    original = document["materials"][source_index]
    material = copy.deepcopy(original)
    material["name"] = f"Panel_{PANEL_LABELS[panel]}_{original['name']}"
    extras = copy.deepcopy(material.get("extras", {}))
    extras.update({
        "panelId": panel,
        "sourceMaterial": original["name"],
        "designUvSet": 1,
    })
    material["extras"] = extras
    cache[key] = len(document["materials"])
    document["materials"].append(material)
    return cache[key]


def make_panel_mesh(document, binary, panel, primitives, layout, material_cache):
    panel_primitives = []

    for source_primitive in primitives:
        panel_triangles = source_primitive["groups"].get(panel, [])
        if not panel_triangles:
            continue

        source = source_primitive["source"]
        attributes = source_primitive["attributes"]
        vertex_keys = []
        vertex_lookup = {}
        output_indices = []

        for triangle, facet in panel_triangles:
            for original_index in triangle:
                key = (original_index, facet if panel == "roof" else None)
                if key not in vertex_lookup:
                    vertex_lookup[key] = len(vertex_keys)
                    vertex_keys.append(key)
                output_indices.append(vertex_lookup[key])

        output_attributes = {}
        for name, accessor_index in source["attributes"].items():
            template = document["accessors"][accessor_index]
            rows = [attributes[name][original_index] for original_index, _ in vertex_keys]
            output_attributes[name] = append_accessor(
                document,
                binary,
                rows,
                template["componentType"],
                template["type"],
                34962,
                template,
            )

        design_uvs = [
            remap_uv(
                panel,
                attributes["POSITION"][original_index],
                facet,
                layout,
            )
            for original_index, facet in vertex_keys
        ]
        output_attributes["TEXCOORD_1"] = append_accessor(
            document,
            binary,
            design_uvs,
            5126,
            "VEC2",
            34962,
        )

        index_template = document["accessors"][source["indices"]]
        output_indices_accessor = append_accessor(
            document,
            binary,
            [(index,) for index in output_indices],
            index_template["componentType"],
            "SCALAR",
            34963,
            index_template,
        )

        primitive = copy.deepcopy(source)
        primitive["attributes"] = output_attributes
        primitive["indices"] = output_indices_accessor
        primitive["material"] = add_panel_material(
            document,
            source_primitive["material_index"],
            panel,
            material_cache,
        )
        panel_primitives.append(primitive)

    if not panel_primitives:
        raise ValueError(f"Could not create a mesh for {panel}")

    return {
        "name": f"Panel_{PANEL_LABELS[panel]}",
        "primitives": panel_primitives,
    }


def tile_regions(layout):
    _, side_tiles, _, roof_cells, cell_width, cell_height = layout
    regions = dict(side_tiles)
    regions.update({
        f"roof:{facet}": (x, y, cell_width, cell_height)
        for facet, (x, y) in roof_cells.items()
    })
    return regions


def triangles_by_key(document, binary, panel_nodes, regions, source_attribute_names):
    triangles = defaultdict(Counter)
    attributes_by_key = defaultdict(Counter)
    roof_facets = Counter()
    for panel, node in panel_nodes.items():
        mesh = document["meshes"][node["mesh"]]
        for primitive in mesh["primitives"]:
            material = document["materials"][primitive["material"]]
            source_material = material["extras"]["sourceMaterial"]
            attribute_values = {
                name: read_accessor(document, binary, primitive["attributes"][name])
                for name in source_attribute_names[source_material]
            }
            positions = attribute_values["POSITION"]
            design_uvs = read_accessor(document, binary, primitive["attributes"]["TEXCOORD_1"])
            indices = [row[0] for row in read_accessor(document, binary, primitive["indices"])]
            for offset in range(0, len(indices), 3):
                vertex_ids = indices[offset:offset + 3]
                triangle_points = [positions[index] for index in vertex_ids]
                points = tuple(sorted(tuple(point) for point in triangle_points))
                triangles[(source_material, panel)][points] += 1
                signature = tuple(
                    tuple(attribute_values[name][vertex])
                    for vertex in vertex_ids
                    for name in source_attribute_names[source_material]
                )
                attributes_by_key[(source_material, panel)][signature] += 1
                uv_triangle = [design_uvs[index] for index in vertex_ids]
                matching_regions = [
                    name
                    for name, region in regions.items()
                    if triangle_in_region(uv_triangle, region)
                ]
                if len(matching_regions) != 1:
                    raise ValueError("A UV triangle must belong to exactly one design region")
                region_name = matching_regions[0]
                if panel == "roof":
                    if not region_name.startswith("roof:"):
                        raise ValueError("A roof triangle escaped the roof design regions")
                    facet = region_name.split(":", 1)[1]
                    roof_facets[(source_material, facet)] += 1
                elif region_name != panel:
                    raise ValueError(f"A triangle was assigned to the wrong panel: {panel}")
    return triangles, attributes_by_key, roof_facets


def triangle_in_region(points, region):
    x, y, width, height = region
    tolerance = 1e-5
    return all(
        x - tolerance <= point[0] <= x + width + tolerance
        and y - tolerance <= point[1] <= y + height + tolerance
        for point in points
    )


def verify_disjoint_regions(regions):
    items = list(regions.items())
    for index, (first_name, first) in enumerate(items):
        ax, ay, aw, ah = first
        for second_name, second in items[index + 1:]:
            bx, by, bw, bh = second
            overlap_x = min(ax + aw, bx + bw) - max(ax, bx)
            overlap_y = min(ay + ah, by + bh) - max(ay, by)
            if overlap_x > 1e-7 and overlap_y > 1e-7:
                raise ValueError(f"UV regions overlap: {first_name} and {second_name}")


def build_model(source_path, output_path):
    document, binary = read_glb(source_path)
    fabric_nodes = [
        (index, node)
        for index, node in enumerate(document["nodes"])
        if node.get("name") == "fabric" and "mesh" in node
    ]
    if len(fabric_nodes) != 1:
        raise ValueError(f"{source_path.name} must have exactly one fabric node")

    fabric_node_index, fabric_node = fabric_nodes[0]
    old_fabric_mesh_index = fabric_node["mesh"]
    source_fabric_mesh = document["meshes"][old_fabric_mesh_index]
    (
        primitives,
        expected_triangles,
        expected_geometry,
        expected_attributes,
        source_attribute_names,
        facet_counts,
        layout,
    ) = read_fabric_primitives(document, binary, source_fabric_mesh)
    regions = tile_regions(layout)
    verify_disjoint_regions(regions)

    panel_meshes = []
    material_cache = {}
    for panel in PANEL_ORDER:
        panel_meshes.append(
            make_panel_mesh(
                document,
                binary,
                panel,
                primitives,
                layout,
                material_cache,
            )
        )

    document["meshes"] = [
        mesh
        for index, mesh in enumerate(document["meshes"])
        if index != old_fabric_mesh_index
    ]
    for index, node in enumerate(document["nodes"]):
        if index == fabric_node_index:
            node.pop("mesh", None)
        elif "mesh" in node and node["mesh"] > old_fabric_mesh_index:
            node["mesh"] -= 1

    fabric_children = list(fabric_node.get("children", []))
    panel_nodes = {}
    for panel, mesh in zip(PANEL_ORDER, panel_meshes):
        mesh_index = len(document["meshes"])
        document["meshes"].append(mesh)
        node_index = len(document["nodes"])
        panel_node = {
            "name": f"Panel_{PANEL_LABELS[panel]}",
            "mesh": mesh_index,
            "extras": {
                "panelId": panel,
                "axis": PANEL_AXES[panel],
                "designUvSet": 1,
            },
        }
        document["nodes"].append(panel_node)
        fabric_children.append(node_index)
        panel_nodes[panel] = panel_node
    fabric_node["children"] = fabric_children

    write_glb(output_path, document, binary)
    return verify_output(
        source_path,
        output_path,
        expected_triangles,
        expected_geometry,
        expected_attributes,
        source_attribute_names,
        facet_counts,
        regions,
    )


def verify_output(
    source_path,
    output_path,
    expected_triangles,
    expected_geometry,
    expected_attributes,
    source_attribute_names,
    facet_counts,
    regions,
):
    document, binary = read_glb(output_path)
    node_by_name = {node.get("name"): node for node in document["nodes"]}
    expected_names = {f"Panel_{PANEL_LABELS[panel]}" for panel in PANEL_ORDER}
    actual_children = set(node_by_name["fabric"].get("children", []))
    actual_names = {document["nodes"][index].get("name") for index in actual_children}
    if actual_names != expected_names:
        raise ValueError(f"Generated panel groups are incorrect: {actual_names}")

    panel_nodes = {
        panel: node_by_name[f"Panel_{PANEL_LABELS[panel]}"]
        for panel in PANEL_ORDER
    }
    actual_triangles, actual_attributes, actual_facets = triangles_by_key(
        document,
        binary,
        panel_nodes,
        regions,
        source_attribute_names,
    )
    if actual_triangles != expected_geometry:
        raise ValueError(f"Fabric triangle coverage changed in {output_path.name}")
    if actual_attributes != expected_attributes:
        raise ValueError(f"Fabric vertex attributes changed in {output_path.name}")
    if actual_facets != facet_counts:
        raise ValueError(f"Roof facet coverage changed in {output_path.name}")

    referenced_materials = {}
    for panel, node in panel_nodes.items():
        for primitive in document["meshes"][node["mesh"]]["primitives"]:
            material = document["materials"][primitive["material"]]
            if material["extras"].get("panelId") != panel:
                raise ValueError(f"{material['name']} is assigned to the wrong panel")
            if material["extras"].get("sourceMaterial") == "Metal_mat":
                raise ValueError("A metal material was included in a fabric panel")
            referenced_materials[material["name"]] = material["extras"]["panelId"]
    if len(referenced_materials) != sum(
        len(document["meshes"][node["mesh"]]["primitives"])
        for node in panel_nodes.values()
    ):
        raise ValueError("Panel materials are not independently identifiable")

    verify_disjoint_regions(regions)
    return expected_triangles, facet_counts, panel_nodes


def main():
    project_root = Path(__file__).resolve().parents[1]
    source_directory = project_root / "public" / "models"
    output_directory = source_directory / "panelized"
    output_directory.mkdir(parents=True, exist_ok=True)

    for filename in MODEL_FILES:
        source_path = source_directory / filename
        output_path = output_directory / f"{source_path.stem}_panels.glb"
        expected, facets, _ = build_model(source_path, output_path)
        material_counts = Counter()
        for (material_name, panel), count in expected.items():
            material_counts[panel] += count
        roof_facets = {
            facet: sum(facets[(material, facet)] for material in FABRIC_MATERIALS)
            for facet in ("front", "back", "right", "left")
        }
        print(f"{source_path.name} -> {output_path.relative_to(project_root)}")
        print("  fabric triangles by panel:", dict(material_counts))
        print("  roof facet triangles:", roof_facets)
        print("  verified five groups, source triangle coverage, and disjoint TEXCOORD_1 regions")


if __name__ == "__main__":
    main()
