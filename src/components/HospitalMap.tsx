"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { HospitalCandidate } from "@/lib/types";

interface HospitalMapProps {
  userLat: number;
  userLng: number;
  hospitals: HospitalCandidate[];
  selectedId: string | null;
  onSelect: (hospital: HospitalCandidate) => void;
}

export default function HospitalMap({
  userLat,
  userLng,
  hospitals,
  selectedId,
  onSelect,
}: HospitalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  const fittedKeyRef = useRef<string>("");

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [userLat, userLng],
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [userLat, userLng]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Crash location marker
    const crashIcon = L.divIcon({
      className: "rah-crash-pin",
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#D92D20;border:3px solid #fff;box-shadow:0 2px 10px rgba(217,45,32,0.5);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([userLat, userLng], { icon: crashIcon })
      .bindPopup("Crash Location")
      .addTo(group);

    const bounds: [number, number][] = [[userLat, userLng]];

    for (const h of hospitals) {
      const isActive = h.id === selectedId;
      bounds.push([h.lat, h.lng]);

      const hospIcon = L.divIcon({
        className: "rah-hosp-pin",
        html: `<div style="width:${isActive ? 30 : 24}px;height:${isActive ? 30 : 24}px;border-radius:9999px;background:${isActive ? "#0F766E" : "#141413"};color:#fff;font-weight:800;font-size:${isActive ? 14 : 12}px;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);">H</div>`,
        iconSize: [isActive ? 30 : 24, isActive ? 30 : 24],
        iconAnchor: [isActive ? 15 : 12, isActive ? 15 : 12],
      });

      const marker = L.marker([h.lat, h.lng], { icon: hospIcon }).addTo(group);
      marker.on("click", () => onSelectRef.current(h));
      marker.bindTooltip(h.name, { direction: "top", offset: [0, -12] });

      if (isActive) {
        if (h.routeGeoJson && h.routeGeoJson.length > 1) {
          L.polyline(h.routeGeoJson, {
            color: "#0F766E",
            weight: 4.5,
            opacity: 0.9,
          }).addTo(group);
        } else {
          L.polyline(
            [
              [userLat, userLng],
              [h.lat, h.lng],
            ],
            {
              color: "#0F766E",
              weight: 3,
              dashArray: "6 6",
              opacity: 0.75,
            }
          ).addTo(group);
        }
      }
    }

    // Fit bounds ONLY when the crash location or hospital list changes —
    // never snap back out when the user zooms in or selects a different pin.
    const nextKey = `${userLat.toFixed(4)},${userLng.toFixed(4)}|${hospitals
      .map((h) => h.id)
      .join(",")}`;
    if (fittedKeyRef.current !== nextKey) {
      fittedKeyRef.current = nextKey;
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
      } else {
        map.setView([userLat, userLng], 13);
      }
    }
  }, [userLat, userLng, hospitals, selectedId]);

  return (
    <div
      ref={containerRef}
      className="h-[220px] w-full overflow-hidden border border-[#111110]"
      aria-label="Nearby trauma hospitals map"
    />
  );
}
