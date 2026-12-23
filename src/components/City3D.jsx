import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { getStatusColor, normalizeStatus, formatDate } from "../utils/api";

// Clean architectural city grid blocks (organized along an urban street network)
const CITY_BLOCKS = [
  // North-West Quadrant
  { x: -5.2, z: -4.0, w: 1.4, d: 1.4, h: 2.6, tone: "#334155", roof: "#475569" },
  { x: -3.2, z: -4.0, w: 1.5, d: 1.3, h: 4.1, tone: "#1e293b", roof: "#334155" },
  { x: -5.2, z: -2.0, w: 1.3, d: 1.4, h: 3.2, tone: "#475569", roof: "#64748b" },
  { x: -3.2, z: -2.0, w: 1.4, d: 1.5, h: 5.0, tone: "#2563eb", roof: "#3b82f6", glass: true },
  // North-East Quadrant
  { x: 3.2, z: -4.0, w: 1.5, d: 1.4, h: 3.6, tone: "#1e3a5f", roof: "#2c5282" },
  { x: 5.2, z: -4.0, w: 1.3, d: 1.3, h: 2.4, tone: "#334155", roof: "#475569" },
  { x: 3.2, z: -2.0, w: 1.4, d: 1.5, h: 4.7, tone: "#0f2942", roof: "#1e4976", glass: true },
  { x: 5.2, z: -2.0, w: 1.4, d: 1.3, h: 2.9, tone: "#475569", roof: "#64748b" },
  // Central Civic Corridor
  { x: -1.1, z: -4.0, w: 1.3, d: 1.3, h: 3.0, tone: "#334155", roof: "#475569" },
  { x: 1.1, z: -4.0, w: 1.3, d: 1.4, h: 3.9, tone: "#1e3a5f", roof: "#2c5282" },
  { x: -1.1, z: -2.0, w: 1.2, d: 1.3, h: 2.2, tone: "#475569", roof: "#64748b" },
  { x: 1.1, z: -2.0, w: 1.4, d: 1.3, h: 5.4, tone: "#1d4ed8", roof: "#2563eb", glass: true },
  // South-West Quadrant
  { x: -5.2, z: 2.0, w: 1.4, d: 1.3, h: 3.4, tone: "#1e293b", roof: "#334155" },
  { x: -3.2, z: 2.0, w: 1.5, d: 1.4, h: 2.7, tone: "#334155", roof: "#475569" },
  { x: -5.2, z: 4.0, w: 1.3, d: 1.4, h: 2.1, tone: "#475569", roof: "#64748b" },
  { x: -3.2, z: 4.0, w: 1.4, d: 1.3, h: 3.9, tone: "#1e3a5f", roof: "#2c5282" },
  // South-Central & South-East
  { x: -1.1, z: 2.0, w: 1.3, d: 1.4, h: 4.3, tone: "#0f2942", roof: "#1e4976", glass: true },
  { x: 1.1, z: 2.0, w: 1.4, d: 1.3, h: 3.1, tone: "#334155", roof: "#475569" },
  { x: 3.2, z: 2.0, w: 1.4, d: 1.4, h: 4.8, tone: "#1e3a5f", roof: "#2c5282" },
  { x: 5.2, z: 2.0, w: 1.3, d: 1.3, h: 2.6, tone: "#475569", roof: "#64748b" },
  { x: -1.1, z: 4.0, w: 1.3, d: 1.3, h: 2.5, tone: "#334155", roof: "#475569" },
  { x: 1.1, z: 4.0, w: 1.4, d: 1.4, h: 3.5, tone: "#1e293b", roof: "#334155" },
  { x: 3.2, z: 4.0, w: 1.3, d: 1.3, h: 2.8, tone: "#475569", roof: "#64748b" },
  { x: 5.2, z: 4.0, w: 1.4, d: 1.4, h: 3.3, tone: "#1e3a5f", roof: "#2c5282" },
];

function Building({ item }) {
  const floors = Math.max(1, Math.floor(item.h));
  return (
    <group position={[item.x, 0, item.z]}>
      {/* Concrete plinth / sidewalk */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[item.w + 0.35, 0.08, item.d + 0.35]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.9} />
      </mesh>

      {/* Main structure */}
      <mesh position={[0, item.h / 2 + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[item.w, item.h, item.d]} />
        <meshStandardMaterial
          color={item.tone}
          roughness={item.glass ? 0.25 : 0.65}
          metalness={item.glass ? 0.45 : 0.15}
        />
      </mesh>

      {/* Rooftop parapet */}
      <mesh position={[0, item.h + 0.14, 0]} castShadow>
        <boxGeometry args={[item.w * 0.78, 0.12, item.d * 0.78]} />
        <meshStandardMaterial color={item.roof} roughness={0.7} />
      </mesh>

      {/* Architectural window bands */}
      {Array.from({ length: floors }).map((_, idx) => (
        <mesh
          key={idx}
          position={[0, 0.65 + idx * 0.85, item.d / 2 + 0.008]}
        >
          <planeGeometry args={[item.w * 0.72, 0.24]} />
          <meshBasicMaterial color={item.glass ? "#bae6fd" : "#cbd5e1"} />
        </mesh>
      ))}
    </group>
  );
}

function RoadNetwork() {
  const hRoads = [-3.0, 0.0, 3.0];
  const vRoads = [-4.2, -2.15, 0.0, 2.15, 4.2];

  return (
    <group>
      {/* Horizontal avenues */}
      {hRoads.map((z, idx) => (
        <group key={`hr-${idx}`} position={[0, 0.015, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[14.4, 0.75]} />
            <meshStandardMaterial color="#1e293b" roughness={0.9} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
            <planeGeometry args={[14.0, 0.05]} />
            <meshBasicMaterial color="#e2e8f0" />
          </mesh>
        </group>
      ))}

      {/* Vertical streets */}
      {vRoads.map((x, idx) => (
        <group key={`vr-${idx}`} position={[x, 0.018, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[0.65, 11.4]} />
            <meshStandardMaterial color="#1e293b" roughness={0.9} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
            <planeGeometry args={[0.045, 11.0]} />
            <meshBasicMaterial color="#e2e8f0" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function IssueMarker({ marker, isSelected, onToggle, onInspect }) {
  const color = getStatusColor(marker.report.status);
  const statusLabel = normalizeStatus(marker.report.status);

  return (
    <group position={[marker.x, 0.1, marker.z]}>
      {/* Ground ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.2, 0.34, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} />
      </mesh>

      {/* Vertical pin pole */}
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 1.0, 12]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.3} roughness={0.4} />
      </mesh>

      {/* Beacon head */}
      <mesh
        position={[0, 1.12, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        onPointerOver={(e) => {
          document.body.style.cursor = "pointer";
          e.object.scale.set(1.25, 1.25, 1.25);
        }}
        onPointerOut={(e) => {
          document.body.style.cursor = "auto";
          e.object.scale.set(1, 1, 1);
        }}
      >
        <sphereGeometry args={[0.22, 24, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.35}
          roughness={0.25}
        />
      </mesh>

      {isSelected && (
        <Html position={[0, 1.65, 0]} center distanceFactor={12}>
          <div className="city3d-tooltip">
            <div className="city3d-tooltip-head">
              <span>#{marker.report.id}</span>
              <span style={{ color, fontWeight: 700 }}>{statusLabel}</span>
            </div>
            <strong>{marker.report.title}</strong>
            <small>
              {marker.report.category_name || "Issue"} ·{" "}
              {marker.report.location || "City Zone"}
            </small>
            <small>{formatDate(marker.report.created_at)}</small>
            {onInspect && (
              <button
                type="button"
                className="city3d-tooltip-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspect(marker.report);
                }}
              >
                View Report
              </button>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

function mapReportsTo3D(reports) {
  const valid = reports.filter(
    (r) =>
      r.latitude != null &&
      r.longitude != null &&
      Number.isFinite(Number(r.latitude)) &&
      Number.isFinite(Number(r.longitude))
  );

  if (valid.length === 0) return [];

  const lats = valid.map((r) => Number(r.latitude));
  const lngs = valid.map((r) => Number(r.longitude));
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;

  // Deterministic offsets if multiple reports share exact coordinates
  const usedSlots = new Map();

  return valid.map((report, index) => {
    const lat = Number(report.latitude);
    const lng = Number(report.longitude);

    let x =
      lngSpan > 0.0005
        ? ((lng - minLng) / lngSpan - 0.5) * 9.5
        : ((index % 5) - 2) * 2.15;
    let z =
      latSpan > 0.0005
        ? (0.5 - (lat - minLat) / latSpan) * 7.5
        : (Math.floor(index / 5) - 1) * 3.0;

    const key = `${x.toFixed(1)},${z.toFixed(1)}`;
    const count = usedSlots.get(key) || 0;
    usedSlots.set(key, count + 1);

    if (count > 0) {
      const angle = count * 1.4;
      x += Math.cos(angle) * 0.75;
      z += Math.sin(angle) * 0.75;
    }

    x = Math.max(-5.8, Math.min(5.8, x));
    z = Math.max(-4.5, Math.min(4.5, z));

    return { report, x, z };
  });
}

function Scene({ reports, selectedId, setSelectedId, onSelectReport }) {
  const markers = useMemo(() => mapReportsTo3D(reports), [reports]);

  return (
    <>
      <color attach="background" args={["#0f172a"]} />
      <fog attach="fog" args={["#0f172a", 16, 30]} />
      <ambientLight intensity={0.85} />
      <directionalLight
        position={[8, 14, 9]}
        intensity={1.6}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Base terrain */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
        receiveShadow
        onClick={() => setSelectedId(null)}
      >
        <planeGeometry args={[16, 13]} />
        <meshStandardMaterial color="#334155" roughness={0.95} />
      </mesh>

      <RoadNetwork />

      {CITY_BLOCKS.map((item, idx) => (
        <Building key={idx} item={item} />
      ))}

      {markers.map((marker) => (
        <IssueMarker
          key={marker.report.id}
          marker={marker}
          isSelected={selectedId === marker.report.id}
          onToggle={() =>
            setSelectedId((prev) =>
              prev === marker.report.id ? null : marker.report.id
            )
          }
          onInspect={onSelectReport}
        />
      ))}

      <OrbitControls
        makeDefault
        minDistance={7}
        maxDistance={21}
        maxPolarAngle={Math.PI / 2.1}
      />
    </>
  );
}

export default function City3D({ reports = [], onSelectReport }) {
  const [selectedId, setSelectedId] = useState(null);

  const mappedCount = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.latitude != null &&
          r.longitude != null &&
          Number.isFinite(Number(r.latitude)) &&
          Number.isFinite(Number(r.longitude))
      ).length,
    [reports]
  );

  return (
    <div className="city3d-container">
      <div className="city3d-overlay-bar">
        <span>
          <strong>{mappedCount}</strong> live report marker
          {mappedCount === 1 ? "" : "s"} plotted
        </span>
        <div className="city3d-legend">
          <span>
            <i style={{ background: getStatusColor("Pending") }} /> Pending
          </span>
          <span>
            <i style={{ background: getStatusColor("Approved") }} /> Approved
          </span>
          <span>
            <i style={{ background: getStatusColor("In Progress") }} /> In
            Progress
          </span>
          <span>
            <i style={{ background: getStatusColor("Completed") }} /> Completed
          </span>
          <span>
            <i style={{ background: getStatusColor("Rejected") }} /> Rejected
          </span>
        </div>
      </div>

      <Canvas camera={{ position: [10, 9.5, 11.5], fov: 44 }} shadows>
        <Scene
          reports={reports}
          selectedId={selectedId}
          setSelectedId={setSelectedId}
          onSelectReport={onSelectReport}
        />
      </Canvas>
    </div>
  );
}
