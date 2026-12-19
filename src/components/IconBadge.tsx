"use client";

import {
  Activity,
  Bone,
  Car,
  Droplet,
  HardHat,
  HeartPulse,
  ShieldAlert,
  Thermometer,
} from "lucide-react";

export function IconBadge({
  iconKey,
  className = "h-6 w-6",
}: {
  iconKey: string;
  className?: string;
}) {
  switch (iconKey) {
    case "shield-alert":
      return <ShieldAlert className={className} strokeWidth={2.2} />;
    case "droplet":
      return <Droplet className={className} strokeWidth={2.2} />;
    case "hard-hat":
      return <HardHat className={className} strokeWidth={2.2} />;
    case "activity":
      return <Activity className={className} strokeWidth={2.2} />;
    case "heart-pulse":
      return <HeartPulse className={className} strokeWidth={2.2} />;
    case "car":
      return <Car className={className} strokeWidth={2.2} />;
    case "bone":
      return <Bone className={className} strokeWidth={2.2} />;
    case "thermometer":
      return <Thermometer className={className} strokeWidth={2.2} />;
    default:
      return <ShieldAlert className={className} strokeWidth={2.2} />;
  }
}
