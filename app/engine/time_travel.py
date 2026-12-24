"""Time-Travel & Historical Replay Engine for Digital Twins.

Records continuous telemetry snapshots and enables:
- CCTV-style scrubbing across past operating minutes/hours
- Fault propagation replay
- Historical comparative analysis
"""

import collections
import time
from typing import Dict, Any, List, Optional

class TimeTravelRecorder:
    def __init__(self, max_history_per_asset: int = 600):
        self.max_history = max_history_per_asset
        # Maps asset_id -> deque of snapshots
        self.buffers: Dict[str, collections.deque] = collections.defaultdict(
            lambda: collections.deque(maxlen=self.max_history)
        )
        self.active_replay_index: Dict[str, Optional[int]] = {}

    def record(self, asset_id: str, snapshot: Dict[str, Any]):
        """Append a real-time telemetry snapshot."""
        # Include an incremental local frame index
        buf = self.buffers[asset_id]
        frame_id = len(buf) if not buf else buf[-1]["frame_id"] + 1
        record_item = dict(snapshot)
        record_item["frame_id"] = frame_id
        record_item["recorded_at"] = time.time()
        buf.append(record_item)

    def get_history(self, asset_id: str, limit: int = 100) -> List[Dict[str, Any]]:
        """Retrieve the latest N historical telemetry points."""
        buf = self.buffers[asset_id]
        if not buf:
            return []
        items = list(buf)
        return items[-limit:]

    def get_timeline_range(self, asset_id: str) -> Dict[str, Any]:
        """Return frame boundaries for scrubbing slider."""
        buf = self.buffers[asset_id]
        if not buf:
            return {"total_frames": 0, "min_frame": 0, "max_frame": 0, "start_time": 0, "end_time": 0}
        return {
            "total_frames": len(buf),
            "min_frame": buf[0]["frame_id"],
            "max_frame": buf[-1]["frame_id"],
            "start_time": buf[0]["timestamp"],
            "end_time": buf[-1]["timestamp"]
        }

    def get_frame_at_index(self, asset_id: str, index: int) -> Optional[Dict[str, Any]]:
        """Retrieve a specific frame by index (0 to len-1)."""
        buf = self.buffers[asset_id]
        if not buf:
            return None
        clamped_idx = max(0, min(len(buf) - 1, index))
        return buf[clamped_idx]
