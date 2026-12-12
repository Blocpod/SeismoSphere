"""Time-parameterized seismic ray paths, separate from the archived waveform solver."""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import obspy
from obspy.geodetics import locations2degrees
from obspy.taup import TauPyModel
from phase import PHASES


def calculate(request):
    name, phases = request['model'], request['phases']
    event, station = request['event'], request['station']
    if name not in ('iasp91', 'ak135') or not 1 <= len(phases) <= 10 or not set(phases) <= PHASES:
        raise ValueError('Choose a supported reference model and phases')
    if not 0 <= event['depth'] <= 800:
        raise ValueError('Select a source depth between 0 and 800 km')
    for point in (event, station):
        if not -90 <= point['lat'] <= 90 or not -180 <= point['lon'] <= 180:
            raise ValueError('Invalid source or receiver coordinates')
    degrees = float(locations2degrees(event['lat'], event['lon'], station['lat'], station['lon']))
    if not 0.01 <= degrees <= 179.99:
        raise ValueError('Choose a receiver between 0.01 and 179.99 degrees from the epicenter')
    model = TauPyModel(name)
    velocity = model.model.s_mod.v_mod
    arrivals = model.get_ray_paths(event['depth'], degrees, phase_list=phases, receiver_depth_in_km=0)
    rows = []
    for i, a in enumerate(arrivals):
        rows.append({
            'index': i, 'phase': a.name, 'timeSeconds': float(a.time),
            'rayParameterSecondsPerDegree': float(a.ray_param_sec_degree),
            'takeoffDegrees': float(a.takeoff_angle), 'incidentDegrees': float(a.incident_angle),
            'samples': [[float(p['time']), float(p['dist']), float(p['depth'])] for p in a.path]
        })
    model_file = Path(obspy.__file__).parent / 'taup' / 'data' / (name + '.npz')
    return {
        'earthRadiusKm': velocity.radius_of_planet, 'mohoKm': velocity.moho_depth,
        'coreKm': velocity.cmb_depth, 'innerCoreKm': velocity.iocb_depth,
        'discontinuitiesKm': velocity.get_discontinuity_depths().tolist(),
        'sampleColumns': ['timeSeconds', 'distanceRadians', 'depthKm'],
        'distanceDegrees': degrees, 'receiverDepthKm': 0, 'arrivals': rows,
        'implementation': {
            'obspy': obspy.__version__, 'numpy': np.__version__, 'model': name,
            'modelSha256': hashlib.sha256(model_file.read_bytes()).hexdigest(),
            'pythonSourceSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
        },
        'limitations': [
            'Spherical 1-D Earth, no local crust, topography, ellipticity or receiver-elevation correction.',
            'These computed branches do not establish a detection or association with a recording.'
        ]
    }


if __name__ == '__main__':
    try:
        print(json.dumps(calculate(json.load(sys.stdin)), allow_nan=False))
    except Exception as error:
        print(json.dumps({'error': str(error)}))
        sys.exit(1)
