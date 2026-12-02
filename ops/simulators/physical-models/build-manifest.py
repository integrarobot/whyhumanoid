#!/usr/bin/env python3
"""Project an unchanged source URDF into a provenance-bearing browser manifest.

This reads, audits and packages robot descriptions; it never authors or rewrites URDF.
Missing physical values remain null. Specified URDF frame defaults are identified explicitly.
"""
import argparse
import hashlib
import json
import math
import pathlib
import shutil
import struct
import xml.etree.ElementTree as ET


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def numbers(text, default=None):
    return [float(x) for x in text.split()] if text is not None else default


def origin(node):
    e = node.find('origin')
    return {'xyz': numbers(e.get('xyz') if e is not None else None, [0, 0, 0]),
            'rpy': numbers(e.get('rpy') if e is not None else None, [0, 0, 0]),
            'explicit': e is not None}


def stl_points(path):
    """Deduplicate source STL vertices, retaining their original metric coordinates."""
    data = path.read_bytes()
    if len(data) >= 84 and 84 + 50 * struct.unpack_from('<I', data, 80)[0] == len(data):
        points = set()
        for i in range(struct.unpack_from('<I', data, 80)[0]):
            for j in range(3):
                points.add(struct.unpack_from('<3f', data, 84 + 50 * i + 12 + 12 * j))
    else:
        points = {tuple(float(x) for x in line.split()[1:4]) for line in data.decode().splitlines() if line.strip().startswith('vertex ')}
    if not points or any(not all(math.isfinite(x) for x in p) for p in points):
        raise ValueError(f'No finite STL vertices: {path}')
    return sorted(points)


def build(urdf, package_root, target, info):
    target.mkdir(parents=True, exist_ok=True)
    source = ET.parse(urdf).getroot()
    gaps, assets, packed = [], [], {}

    def asset(filename, collision=False):
        name = filename
        if name.startswith('package://'):
            package, name = name[len('package://'):].split('/', 1)
            if package != info.get('package'):
                gaps.append({'kind': 'external-package', 'package': package, 'filename': filename})
                return {'sourceFilename': filename, 'asset': None}
        relative = pathlib.PurePosixPath(name)
        if relative.is_absolute() or '..' in relative.parts:
            gaps.append({'kind': 'nonlocal-mesh-reference', 'filename': filename})
            return {'sourceFilename': filename, 'asset': None}
        src = package_root / name
        if not src.is_file():
            gaps.append({'kind': 'missing-mesh', 'filename': filename})
            return {'sourceFilename': filename, 'asset': None}
        dest = target / name
        if name not in packed:
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dest)
            packed[name] = {'path': name, 'url': info['browserBase'] + name, 'sha256': sha(src), 'bytes': src.stat().st_size}
            assets.append(packed[name])
        result = {'sourceFilename': filename, 'asset': name}
        if collision and src.suffix.lower() == '.stl':
            points = stl_points(src)
            point_path = 'collision-vertices/' + relative.name + '.f32'
            binary = target / point_path
            binary.parent.mkdir(parents=True, exist_ok=True)
            binary.write_bytes(b''.join(struct.pack('<3f', *point) for point in points))
            result['vertexData'] = {'path': point_path, 'url': info['browserBase'] + point_path, 'encoding': 'float32-le-xyz', 'count': len(points), 'sha256': sha(binary), 'scope': 'Original mesh vertices; using their convex hull is an engine approximation, not the original triangle surface.'}
            if not any(a['path'] == point_path for a in assets):
                assets.append({'path': point_path, 'url': info['browserBase'] + point_path, 'sha256': sha(binary), 'bytes': binary.stat().st_size})
        return result

    def shape(e, collision=False):
        g = e.find('geometry')
        if g is None or len(g) != 1:
            gaps.append({'kind': 'invalid-geometry', 'name': e.get('name')})
            return None
        g = g[0]
        geometry = {'type': g.tag}
        if g.tag == 'box': geometry['size'] = numbers(g.get('size'))
        elif g.tag == 'sphere': geometry['radius'] = float(g.get('radius'))
        elif g.tag == 'cylinder': geometry.update(radius=float(g.get('radius')), length=float(g.get('length')))
        elif g.tag == 'mesh': geometry.update(asset(g.get('filename'), collision), scale=numbers(g.get('scale'), [1, 1, 1]))
        else: gaps.append({'kind': 'unsupported-geometry', 'type': g.tag})
        result = {'name': e.get('name'), 'origin': origin(e), 'geometry': geometry}
        material = e.find('material')
        if material is not None:
            color = material.find('color')
            result['material'] = {'name': material.get('name'), 'rgba': numbers(color.get('rgba')) if color is not None else None}
        return result

    fixed_children = {j.find('child').get('link') for j in source.findall('joint') if j.get('type') == 'fixed'}
    links = []
    for link in source.findall('link'):
        name = link.get('name')
        inertial = link.find('inertial')
        record = {'name': name, 'inertial': None,
                  'collisions': [shape(e, True) for e in link.findall('collision')],
                  'visuals': [shape(e) for e in link.findall('visual')]}
        if inertial is not None:
            mass, inertia = inertial.find('mass'), inertial.find('inertia')
            record['inertial'] = {'mass': float(mass.get('value')) if mass is not None else None,
                                  'origin': origin(inertial),
                                  'inertia': {k: float(inertia.get(k)) if inertia is not None and inertia.get(k) is not None else None for k in ('ixx', 'ixy', 'ixz', 'iyy', 'iyz', 'izz')}}
            if record['inertial']['mass'] is None or record['inertial']['mass'] <= 0:
                gaps.append({'kind': 'unknown-or-nonpositive-mass', 'link': name, 'value': record['inertial']['mass']})
        else:
            gaps.append({'kind': 'missing-inertial', 'link': name,
                         'hasGeometry': bool(record['collisions'] or record['visuals']),
                         'hasCollision': bool(record['collisions']), 'hasVisuals': bool(record['visuals']),
                         'fixedChild': name in fixed_children,
                         'scope': 'No physical value is inferred. A fixed frame with no collision can be merged into its parent without assigning an invented mass.'})
        links.append(record)
    joints = []
    for joint in source.findall('joint'):
        limit, axis, dynamics, mimic = joint.find('limit'), joint.find('axis'), joint.find('dynamics'), joint.find('mimic')
        values = {k: float(limit.get(k)) if limit is not None and limit.get(k) is not None else None for k in ('lower', 'upper', 'effort', 'velocity')}
        for key in ('effort', 'velocity'):
            if joint.get('type') != 'fixed' and (values[key] is None or values[key] < 0):
                gaps.append({'kind': 'unknown-actuation-limit', 'joint': joint.get('name'), 'field': key, 'sourceValue': values[key]})
        joints.append({'name': joint.get('name'), 'type': joint.get('type'),
                       'parent': joint.find('parent').get('link'), 'child': joint.find('child').get('link'),
                       'origin': origin(joint), 'axis': numbers(axis.get('xyz') if axis is not None else None, [1, 0, 0]),
                       'axisExplicit': axis is not None, 'limit': values,
                       'dynamics': {k: float(dynamics.get(k)) if dynamics is not None and dynamics.get(k) is not None else None for k in ('damping', 'friction')},
                       'mimic': dict(mimic.attrib) if mimic is not None else None})
    roots = set(l['name'] for l in links) - set(j['child'] for j in joints)
    if len(roots) != 1: gaps.append({'kind': 'invalid-root-count', 'roots': sorted(roots)})
    shutil.copyfile(urdf, target / 'model.urdf')
    assets.insert(0, {'path': 'model.urdf', 'url': info['browserBase'] + 'model.urdf', 'sha256': sha(urdf), 'bytes': urdf.stat().st_size})
    manifest = {'schema': 'physical-model-v1', **info,
                'units': {'length': 'm', 'mass': 'kg', 'angle': 'rad', 'inertia': 'kg m2'},
                'rootLink': next(iter(roots)) if len(roots) == 1 else None,
                'links': links, 'joints': joints, 'assets': assets, 'gaps': gaps,
                'defaults': 'Omitted URDF origin is identity, axis is [1,0,0], mesh scale is [1,1,1], per URDF semantics. Missing mass, inertia and actuation limits are never filled.',
                'scope': 'Source robot description, not a validated digital twin. No calibrated contact material, learned policy or hardware actuation identification is implied.'}
    (target / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--urdf', type=pathlib.Path, required=True)
    parser.add_argument('--package-root', type=pathlib.Path, required=True)
    parser.add_argument('--target', type=pathlib.Path, required=True)
    parser.add_argument('--info', type=pathlib.Path, required=True)
    args = parser.parse_args()
    result = build(args.urdf, args.package_root, args.target, json.loads(args.info.read_text()))
    print(json.dumps({'id': result['id'], 'links': len(result['links']), 'joints': len(result['joints']), 'assets': len(result['assets']), 'gaps': result['gaps']}))
