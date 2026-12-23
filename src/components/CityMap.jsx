import { useMemo, useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  LayersControl,
  CircleMarker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Search, RotateCcw, MapPin, Eye } from "lucide-react";
import {
  normalizeStatus,
  getStatusColor,
  formatDate,
} from "../utils/api";
import StatusBadge from "./StatusBadge";

const DEFAULT_CENTER = [33.799, 72.7];

// Har report ke marker ka apna rang (status se alag) — is tarah
// har complaint map par alag nazar aati hai.
const MARKER_COLORS = [
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#65a30d",
  "#ea580c",
  "#0d9488",
];

function getMarkerColor(report) {
  const id = Number(report?.id);
  if (!Number.isFinite(id)) return MARKER_COLORS[0];
  return MARKER_COLORS[Math.abs(Math.trunc(id)) % MARKER_COLORS.length];
}

function MapViewportSync({ center, reports }) {
  const map = useMap();

  useEffect(() => {
    if (!reports || reports.length === 0) return;
    const valid = reports.filter(
      (r) =>
        r.latitude != null &&
        r.longitude != null &&
        Number.isFinite(Number(r.latitude)) &&
        Number.isFinite(Number(r.longitude))
    );
    if (valid.length === 1) {
      map.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 14);
    }
  }, [reports, map]);

  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);

  return null;
}

function CoordinatePickerHandler({ onPick }) {
  useMapEvents({
    click(e) {
      if (onPick) {
        onPick(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    },
  });
  return null;
}

export function CoordinatePickerMap({ latitude, longitude, onPick }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const hasValid = Number.isFinite(lat) && Number.isFinite(lng) && latitude !== "" && longitude !== "";
  const position = hasValid ? [lat, lng] : DEFAULT_CENTER;

  return (
    <div className="coord-picker-map">
      <MapContainer
        center={position}
        zoom={14}
        scrollWheelZoom
        style={{ height: "220px", width: "100%", borderRadius: "10px" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <CoordinatePickerHandler onPick={onPick} />
        {hasValid && (
          <CircleMarker
            center={position}
            radius={9}
            pathOptions={{
              color: "#60a5fa",
              fillColor: "#3b82f6",
              fillOpacity: 0.9,
              weight: 2,
            }}
          />
        )}
      </MapContainer>
      <small className="coord-picker-hint">
        <MapPin size={12} /> Click anywhere on the map to set report coordinates.
      </small>
    </div>
  );
}

export default function CityMap({
  reports = [],
  categories = [],
  onSelectReport,
  compact = false,
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [resetCenter, setResetCenter] = useState(null);

  const categoryOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => c.name);
    }
    const set = new Set(
      reports.map((r) => r.category_name).filter(Boolean)
    );
    return Array.from(set);
  }, [categories, reports]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((report) => {
      if (report.latitude == null || report.longitude == null) return false;
      const lat = Number(report.latitude);
      const lng = Number(report.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

      const normalizedStatus = normalizeStatus(report.status);
      if (statusFilter !== "All" && normalizedStatus !== statusFilter) {
        return false;
      }

      const catName = report.category_name || "Uncategorized";
      if (categoryFilter !== "All" && catName !== categoryFilter) {
        return false;
      }

      if (q) {
        const haystack = [
          report.title,
          report.location,
          report.description,
          catName,
          normalizedStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [reports, search, categoryFilter, statusFilter]);

  const initialCenter = useMemo(() => {
    const first = filteredReports[0];
    if (first) {
      return [Number(first.latitude), Number(first.longitude)];
    }
    return DEFAULT_CENTER;
  }, [filteredReports]);

  function handleReset() {
    setSearch("");
    setCategoryFilter("All");
    setStatusFilter("All");
    setResetCenter([...DEFAULT_CENTER]);
  }

  return (
    <div className="gis-map-shell">
      {!compact && (
        <div className="gis-toolbar">
          <div className="gis-search-box">
            <Search size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reports by title, location, or category..."
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="All">All Categories</option>
            {categoryOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Rejected">Rejected</option>
          </select>

          <button
            type="button"
            className="btn-secondary gis-reset-btn"
            onClick={handleReset}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      )}

      <div className="gis-legend-bar">
        <span className="gis-count">
          Showing <strong>{filteredReports.length}</strong> mapped report
          {filteredReports.length === 1 ? "" : "s"}
        </span>
        <div className="gis-legend-items">
          {[
            { label: "Pending", color: getStatusColor("Pending") },
            { label: "Approved", color: getStatusColor("Approved") },
            { label: "In Progress", color: getStatusColor("In Progress") },
            { label: "Completed", color: getStatusColor("Completed") },
            { label: "Rejected", color: getStatusColor("Rejected") },
          ].map((item) => (
            <span className="gis-legend-item" key={item.label}>
              <span
                className="gis-legend-dot"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <MapContainer
        center={initialCenter}
        zoom={14}
        scrollWheelZoom
        className={compact ? "city-map" : "city-map city-map-large"}
      >
        <MapViewportSync center={resetCenter} reports={filteredReports} />

        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="Street Map (OpenStreetMap)">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="Satellite Imagery (Esri)">
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="Clean Light (CartoDB)">
            <TileLayer
              attribution='&copy; <a href="https://carto.com/">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
            />
          </LayersControl.BaseLayer>

          <LayersControl.Overlay checked name="City Issue Markers">
            <>
              {filteredReports.map((report) => {
                const color = getMarkerColor(report);

                return (
                  <CircleMarker
                    key={report.id}
                    center={[
                      Number(report.latitude),
                      Number(report.longitude),
                    ]}
                    radius={10}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 2,
                      fillColor: color,
                      fillOpacity: 0.92,
                    }}
                  >
                    <Popup>
                      <div className="map-popup-card">
                        <div className="map-popup-header">
                          <span className="map-popup-id">#{report.id}</span>
                          <StatusBadge status={report.status} />
                        </div>
                        <strong className="map-popup-title">
                          {report.title}
                        </strong>
                        <div className="map-popup-meta">
                          <div>
                            <strong>Category:</strong>{" "}
                            {report.category_name || "Uncategorized"}
                          </div>
                          <div>
                            <strong>Location:</strong>{" "}
                            {report.location || "Not provided"}
                          </div>
                          <div>
                            <strong>Priority:</strong>{" "}
                            {report.priority || "Medium"}
                          </div>
                          <div>
                            <strong>Date:</strong>{" "}
                            {formatDate(report.created_at)}
                          </div>
                        </div>
                        {onSelectReport && (
                          <button
                            type="button"
                            className="map-popup-btn"
                            onClick={() => onSelectReport(report)}
                          >
                            <Eye size={13} />
                            View Details
                          </button>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </>
          </LayersControl.Overlay>
        </LayersControl>
      </MapContainer>
    </div>
  );
}
